import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import {
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  FlatList,
  type ListRenderItemInfo,
  Pressable,
  RefreshControl,
  ScrollView,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { IconSymbol } from '@/components/ui/icon-symbol';
import { Button, Chip, Stack, Text, useToast } from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { fontFamilyFor, MIN_TOUCH_TARGET, radius, space, typography } from '@/src/design/tokens';
import { isolate } from '@/src/lib/bidi';
import { apiErrorCopy } from '@/src/lib/api-error-copy';
import { withTalentRoute } from '@/src/lib/route-guard';
import {
  listOpenRoles,
  listSavedRoles,
  saveRole,
  unsaveRole,
} from '@/src/lib/discovery-client';
import { BookmarkButton, RoleCard } from '@/src/screens/search/RoleCard';
import { RoleFilterSheet, type RoleFilters } from '@/src/screens/search/RoleFilterSheet';
import type { DiscoverRoleView } from '@/src/shared/dto/discovery';
import type { DiscoverSort } from '@/src/shared/enums';

// =============================================================================
// Talent Roles tab (ON-SET Phase 7, restyled for ON-SET 2 / T-02).
// -----------------------------------------------------------------------------
// Role-fit ranking with a Best match / Newest order, free-text search, a
// filter sheet, bookmark toggles, and the saved list behind the bookmark in
// the title row. No bell here: it lives on Today only.
//
// The route file is still `explore.tsx` on purpose. Persisted
// `Notification.actionRoute` values point at /(tabs)/explore, and renaming
// the file would break every one of them. Phase 8 owns the nav restructure
// (Home / Tapes / Search / Chat / Me) together with the deep-link aliases
// that make the rename safe — they are the same change and belong in the
// same phase. Only the visible label moves now.
// =============================================================================

const PAGE_SIZE = 20;
const END_REACHED_THRESHOLD = 0.4;
const INITIAL_NUM_TO_RENDER = 8;
const WINDOW_SIZE = 7;
/**
 * How long to wait after the last keystroke before searching. Long enough
 * that typing "commercial" is one request rather than ten; short enough
 * that it still feels like the list is reacting to you.
 */
const SEARCH_DEBOUNCE_MS = 400;
/** The server rejects anything shorter, so don't spend a request on it. */
const SEARCH_MIN_LENGTH = 2;

type Tab = 'open' | 'drafts';

type Load =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | {
      status: 'ready';
      items: DiscoverRoleView[];
      nextCursor: string | null;
      truncated: boolean;
    };

function SearchScreen() {
  const { t, i18n } = useTranslation();
  const lang: 'en' | 'ar' = i18n.language === 'en' ? 'en' : 'ar';
  const theme = useTheme(lang);
  const router = useRouter();
  const toast = useToast();

  const { tab: tabParam } = useLocalSearchParams<{ tab?: string }>();

  const [tab, setTab] = useState<Tab>('open');
  const [sort, setSort] = useState<DiscoverSort>('MATCH');
  const [queryText, setQueryText] = useState('');
  const [appliedQuery, setAppliedQuery] = useState('');
  const [filters, setFilters] = useState<RoleFilters>({});
  const [filtersOpen, setFiltersOpen] = useState(false);

  const [load, setLoad] = useState<Load>({ status: 'idle' });
  /**
   * Bumped by `restart()`. This — not the identity of `refresh` — is what
   * drives a reload, so exactly one request fires per control change.
   *
   * Deriving it from `refresh`'s identity instead fires twice (once for the
   * changed filter, once for the 'loading' state restart sets); keying only
   * off `load.status` strands the spinner forever when a control is
   * re-selected with the value it already had, because nothing downstream
   * changes to trigger the fetch.
   */
  const [reloadKey, setReloadKey] = useState(0);
  // Drafts badge. Seeded from the drafts read's `total`, then kept in step
  // locally as bookmarks toggle — a badge that only updates when you open
  // the tab it describes is worse than no badge.
  const [savedCount, setSavedCount] = useState<number | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const hasLoadedRef = useRef(false);
  // Synchronous in-flight guard — useState read inside onEndReached is
  // subject to stale closures, so the lock lives in a ref.
  const loadingMoreRef = useRef(false);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  /**
   * Monotonic request id. Every fetch stamps it and drops its own result if
   * a newer one started meanwhile — without this, a slow request for "act"
   * can land after a fast one for "actor" and repaint the stale list.
   */
  const requestSeq = useRef(0);

  const filterCount = Object.values(filters).filter((v) => v !== undefined).length;

  const fetchPage = useCallback(
    (cursor?: string) => {
      if (tab === 'drafts') {
        return listSavedRoles({ limit: PAGE_SIZE, cursor });
      }
      return listOpenRoles({
        limit: PAGE_SIZE,
        cursor,
        sort,
        ...(appliedQuery.length >= SEARCH_MIN_LENGTH ? { q: appliedQuery } : {}),
        ...filters,
      });
    },
    [tab, sort, appliedQuery, filters],
  );

  const refresh = useCallback(async () => {
    const seq = ++requestSeq.current;
    try {
      const result = await fetchPage();
      if (seq !== requestSeq.current) return;
      setLoad({
        status: 'ready',
        items: result.items,
        nextCursor: result.nextCursor,
        truncated: result.truncated,
      });
      // `total` is non-null only on the drafts read — see the DTO.
      if (result.total !== null) setSavedCount(result.total);
      hasLoadedRef.current = true;
    } catch (err) {
      if (seq !== requestSeq.current) return;
      // First-load errors surface; later ones keep the list on screen and
      // let the user pull again.
      if (!hasLoadedRef.current) {
        const message = apiErrorCopy(err, t, { fallbackKey: 'explore.errorLoad' });
        setLoad({ status: 'error', message });
      }
    }
  }, [fetchPage, t]);

  // Held in a ref so the focus effect can call the CURRENT refresh without
  // taking a dependency on its identity — which is what caused the double
  // fetch when both it and `load.status` were dependencies.
  // Updated in an effect, not during render (react-hooks/refs).
  const refreshRef = useRef(refresh);
  useEffect(() => {
    refreshRef.current = refresh;
  }, [refresh]);

  // Fires on focus, and once per `restart()`. Nothing else.
  //
  // reloadKey is read here purely so exhaustive-deps sees a real use. It IS
  // the trigger: dropping it from the deps (which the rule would otherwise
  // demand) turns every restart() into a spinner that never resolves.
  const reloadSignal = reloadKey;
  useFocusEffect(
    useCallback(() => {
      void reloadSignal;
      void refreshRef.current();
    }, [reloadSignal]),
  );

  const onRefresh = async () => {
    setRefreshing(true);
    await refresh();
    setRefreshing(false);
  };

  const loadMore = useCallback(async () => {
    if (load.status !== 'ready' || !load.nextCursor) return;
    if (loadingMoreRef.current) return;
    loadingMoreRef.current = true;
    setLoadingMore(true);
    const cursor = load.nextCursor;
    try {
      const result = await fetchPage(cursor);
      setLoad((prev) => {
        // Drop the page if a refresh replaced the list while in flight.
        if (prev.status !== 'ready' || prev.nextCursor !== cursor) return prev;
        // Append + dedupe by id: a refresh racing a page fetch, or a role
        // shifting position as new ones publish, must not double-render.
        const seen = new Set(prev.items.map((item) => item.id));
        return {
          status: 'ready',
          items: [...prev.items, ...result.items.filter((i) => !seen.has(i.id))],
          nextCursor: result.nextCursor,
          truncated: result.truncated,
        };
      });
    } catch {
      // Silent — pull-to-refresh recovers.
    } finally {
      loadingMoreRef.current = false;
      setLoadingMore(false);
    }
  }, [load, fetchPage]);

  /**
   * Re-run the query from scratch. Safe to call when nothing actually
   * changed — the reloadKey bump guarantees the fetch that clears the
   * spinner this sets.
   */
  const restart = useCallback(() => {
    hasLoadedRef.current = false;
    setLoad({ status: 'loading' });
    setReloadKey((k) => k + 1);
  }, []);

  // Deep-link into a segment: `/(tabs)/explore?tab=drafts` from the Hub's
  // Drafts counter.
  //
  // Applied on focus and then cleared: a tab screen stays mounted, and a param
  // left in place would drag the user back to Drafts every time they returned
  // to Search, overriding the segment they picked by hand.
  //
  // `restart()` is not optional here. Switching the segment by hand does
  // setTab + restart together; setting the tab alone would show the Drafts
  // segment over the open-roles list, because the focus refresh above closes
  // over the tab value from before this update.
  useFocusEffect(
    useCallback(() => {
      if (tabParam !== 'drafts' && tabParam !== 'open') return;
      setTab(tabParam);
      router.setParams({ tab: '' });
      restart();
    }, [tabParam, router, restart]),
  );

  const onChangeQuery = useCallback(
    (value: string) => {
      setQueryText(value);
      if (debounceRef.current) clearTimeout(debounceRef.current);
      debounceRef.current = setTimeout(() => {
        const trimmed = value.trim();
        // Clearing the box must reset the feed, so an empty string is a real
        // state change even though it never reaches the server as `q`.
        if (trimmed.length >= SEARCH_MIN_LENGTH || trimmed.length === 0) {
          setAppliedQuery(trimmed);
          restart();
        }
      }, SEARCH_DEBOUNCE_MS);
    },
    [restart],
  );

  /**
   * Seed the Drafts badge once per session.
   *
   * Without this the badge only appears after you have already opened
   * Drafts — which defeats the point of a badge whose whole job is to pull
   * you in there. One `limit=1` request buys the count; every later change
   * is tracked locally by the bookmark toggle.
   */
  useEffect(() => {
    if (savedCount !== null) return;
    let cancelled = false;
    void listSavedRoles({ limit: 1 })
      .then((r) => {
        if (!cancelled && r.total !== null) setSavedCount(r.total);
      })
      // A badge is not worth an error state. Staying null hides it.
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [savedCount]);

  // A pending debounce must not fire into an unmounted screen.
  useEffect(
    () => () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    },
    [],
  );

  /**
   * Optimistic bookmark toggle. The list repaints before the request lands
   * — a bookmark that waits on a round-trip feels broken — and reverts with
   * a toast if the server disagrees.
   *
   * Q2.7 (T-33): on the Drafts tab an unsave REMOVES the card instead of
   * flipping its bookmark. The Drafts tab is the list of saved roles, so a
   * card that stays put under a decremented badge reads as a failed tap.
   * The row is put back at the index it came from if the server refuses —
   * appending it would silently reorder the list.
   */
  const onToggleSave = useCallback(
    async (role: DiscoverRoleView) => {
      const next = !role.savedByMe;
      const removeFromList = !next && tab === 'drafts';
      let removedAt = -1;

      setSavedCount((c) => (c === null ? c : Math.max(0, c + (next ? 1 : -1))));
      setLoad((prev) => {
        if (prev.status !== 'ready') return prev;
        if (removeFromList) {
          removedAt = prev.items.findIndex((i) => i.id === role.id);
          return { ...prev, items: prev.items.filter((i) => i.id !== role.id) };
        }
        return {
          ...prev,
          items: prev.items.map((i) =>
            i.id === role.id ? { ...i, savedByMe: next } : i,
          ),
        };
      });

      try {
        await (next ? saveRole(role.id) : unsaveRole(role.id));
        if (removeFromList) toast.showSuccess(t('search.saved.removed'));
      } catch (err) {
        setSavedCount((c) => (c === null ? c : Math.max(0, c + (next ? -1 : 1))));
        setLoad((prev) => {
          if (prev.status !== 'ready') return prev;
          if (removeFromList) {
            if (prev.items.some((i) => i.id === role.id)) return prev;
            const items = [...prev.items];
            items.splice(removedAt < 0 ? items.length : removedAt, 0, role);
            return { ...prev, items };
          }
          return {
            ...prev,
            items: prev.items.map((i) =>
              i.id === role.id ? { ...i, savedByMe: !next } : i,
            ),
          };
        });
        toast.showError(
          apiErrorCopy(err, t, { fallbackKey: 'search.saved.error' }),
        );
      }
    },
    [tab, toast, t],
  );

  const renderRow = useCallback(
    ({ item }: ListRenderItemInfo<DiscoverRoleView>) => (
      <RoleCard
        role={item}
        lang={lang}
        onToggleSave={onToggleSave}
        onPress={() =>
          router.push({
            pathname: '/roles/[id]',
            params: { id: item.id, projectId: item.project.id },
          } as never)
        }
      />
    ),
    [lang, router, onToggleSave],
  );

  const sortChip = (value: DiscoverSort, label: string) => (
    <Chip
      label={label}
      selected={sort === value}
      size="sm"
      onPress={() => {
        if (sort === value) return;
        setSort(value);
        restart();
      }}
    />
  );

  const header = useMemo(
    () => (
      <Stack gap={3} style={{ marginBottom: space[4] }}>
        {/* Tab root: large title, bar item trailing on the same row. The
            bookmark switches the list to the roles you saved (T-02). */}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[3] }}>
          <Text variant="largeTitle" accessibilityRole="header" style={{ flex: 1 }}>
            {t('search.title')}
          </Text>
          <BookmarkButton
            saved={tab === 'drafts'}
            label={
              savedCount !== null && savedCount > 0
                ? `${t('search.tabs.drafts')}, ${savedCount}`
                : t('search.tabs.drafts')
            }
            onPress={() => {
              setTab(tab === 'drafts' ? 'open' : 'drafts');
              restart();
            }}
          />
        </View>

        {tab === 'drafts' ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[3] }}>
            <Text variant="headline" style={{ flex: 1 }}>
              {savedCount !== null && savedCount > 0
                ? t('search.savedTitleCount', { count: savedCount })
                : t('search.tabs.drafts')}
            </Text>
            <Pressable
              onPress={() => {
                setTab('open');
                restart();
              }}
              accessibilityRole="button"
              style={{ minHeight: MIN_TOUCH_TARGET, justifyContent: 'center' }}
            >
              <Text variant="label" tone="accent">
                {t('search.allRoles')}
              </Text>
            </Pressable>
          </View>
        ) : (
          <>
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: space[2],
                backgroundColor: theme.chip,
                borderRadius: radius.md,
                paddingHorizontal: space[3],
                minHeight: MIN_TOUCH_TARGET,
              }}
            >
              <IconSymbol name="magnifyingglass" size={17} color={theme.text.tertiary} />
              <TextInput
                value={queryText}
                onChangeText={onChangeQuery}
                placeholder={t('search.placeholder')}
                placeholderTextColor={theme.text.tertiary}
                returnKeyType="search"
                autoCorrect={false}
                style={{
                  flex: 1,
                  minHeight: MIN_TOUCH_TARGET,
                  color: theme.text.primary,
                  fontFamily: fontFamilyFor(lang),
                  fontSize: typography.scale.callout.size,
                  textAlign: lang === 'ar' ? 'right' : 'left',
                  paddingVertical: 0,
                }}
                accessibilityLabel={t('search.placeholder')}
              />
            </View>

            {/* One control row: the filter sheet, then the two orders. */}
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={{ marginHorizontal: -space[4] }}
              contentContainerStyle={{ paddingHorizontal: space[4], gap: space[2] }}
            >
              <Chip
                label={
                  filterCount > 0
                    ? t('search.filters.titleCount', { count: filterCount })
                    : t('search.filters.title')
                }
                selected={filterCount > 0}
                size="sm"
                onPress={() => setFiltersOpen(true)}
                accessibilityLabel={t('search.filters.title')}
              />
              {sortChip('MATCH', t('search.sort.match'))}
              {sortChip('NEWEST', t('search.sort.newest'))}
            </ScrollView>
          </>
        )}
      </Stack>
    ),
    // sortChip closes over sort/restart, both listed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [t, tab, sort, queryText, filterCount, theme, restart, savedCount, onChangeQuery, lang],
  );

  if (load.status === 'loading' || load.status === 'idle') {
    return (
      <ScreenShell>
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator color={theme.text.secondary} />
        </View>
      </ScreenShell>
    );
  }

  if (load.status === 'error') {
    return (
      <ScreenShell>
        <View
          style={{
            flex: 1,
            alignItems: 'center',
            justifyContent: 'center',
            paddingHorizontal: space[5],
          }}
        >
          <Stack gap={4} style={{ alignItems: 'center' }}>
            <Text variant="title3" tone="primary" align="center">
              {t('explore.errorLoad')}
            </Text>
            <Text variant="callout" tone="secondary" align="center">
              {load.message}
            </Text>
            <Button
              label={t('explore.retry')}
              variant="secondary"
              size="md"
              onPress={() => {
                setLoad({ status: 'loading' });
                void refresh();
              }}
            />
          </Stack>
        </View>
      </ScreenShell>
    );
  }

  const isFiltered =
    tab === 'open' && (filterCount > 0 || appliedQuery.length >= SEARCH_MIN_LENGTH);

  return (
    <ScreenShell>
      <FlatList
        data={load.items}
        keyExtractor={(item) => item.id}
        renderItem={renderRow}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          paddingHorizontal: space[4],
          paddingTop: space[2],
          paddingBottom: space[16],
        }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={theme.text.secondary}
          />
        }
        onEndReached={() => void loadMore()}
        onEndReachedThreshold={END_REACHED_THRESHOLD}
        initialNumToRender={INITIAL_NUM_TO_RENDER}
        windowSize={WINDOW_SIZE}
        ItemSeparatorComponent={RowGap}
        ListHeaderComponent={header}
        ListEmptyComponent={
          // No box: nothing here to act on except the one button.
          <View style={{ paddingVertical: space[8], paddingHorizontal: space[4] }}>
            <Stack gap={3} style={{ alignItems: 'center' }}>
              <Text variant="title3" tone="primary" align="center">
                {tab === 'drafts'
                  ? t('search.emptyDrafts')
                  : isFiltered && filterCount === 0
                    ? t('search.emptyQuery', { query: isolate(appliedQuery) })
                    : isFiltered
                      ? t('search.emptyFiltered')
                      : t('explore.empty')}
              </Text>
              <Text variant="callout" tone="secondary" align="center">
                {tab === 'drafts'
                  ? t('search.emptyDraftsHint')
                  : isFiltered && filterCount === 0
                    ? t('search.emptyQueryHint')
                    : isFiltered
                      ? t('search.emptyFilteredHint')
                      : t('explore.emptyHint')}
              </Text>
              {isFiltered ? (
                <Button
                  label={filterCount === 0 ? t('search.clearSearch') : t('search.clearFilters')}
                  variant="secondary"
                  size="md"
                  onPress={() => {
                    setFilters({});
                    setQueryText('');
                    setAppliedQuery('');
                    restart();
                  }}
                />
              ) : null}
            </Stack>
          </View>
        }
        ListFooterComponent={
          <>
            {loadingMore ? (
              <View style={{ paddingVertical: space[4], marginTop: space[3] }}>
                <ActivityIndicator color={theme.text.secondary} />
              </View>
            ) : null}
            {/* Best match ranks within a bounded window. Saying so beats
                letting the end of the window read as the end of the feed —
                there ARE older open roles, they just weren't scored. */}
            {!loadingMore && load.truncated && !load.nextCursor ? (
              <View style={{ paddingVertical: space[5], paddingHorizontal: space[2] }}>
                <Text variant="footnote" tone="secondary" align="center">
                  {t('search.truncated')}
                </Text>
              </View>
            ) : null}
          </>
        }
      />

      <RoleFilterSheet
        visible={filtersOpen}
        initial={filters}
        onCancel={() => setFiltersOpen(false)}
        onApply={(next) => {
          setFiltersOpen(false);
          setFilters(next);
          restart();
        }}
      />
    </ScreenShell>
  );
}

// ON-SET flat tab-screen chrome — plain theme.bg canvas + safe area.
function ScreenShell({ children }: { children?: ReactNode }) {
  const theme = useTheme();
  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <SafeAreaView style={{ flex: 1 }} edges={['top']}>
        {children}
      </SafeAreaView>
    </View>
  );
}

function RowGap() {
  return <View style={{ height: space[3] }} />;
}

export default withTalentRoute(SearchScreen);
