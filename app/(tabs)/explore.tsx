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
  RefreshControl,
  ScrollView,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { IconSymbol } from '@/components/ui/icon-symbol';
import { Button, Chip, Stack, Text, useToast } from '@/src/design/components';
import { StateIllustration } from '@/src/design/illustrations/StateIllustration';
import { useTheme } from '@/src/design/theme';
import { fontFamilyFor, MIN_TOUCH_TARGET, radius, space, typography } from '@/src/design/tokens';
import { useTabBarInset } from '@/src/design/use-tab-bar-inset';
import { isolate } from '@/src/lib/bidi';
import { apiErrorCopy } from '@/src/lib/api-error-copy';
import {
  projectTypeFilterForServer,
  projectTypeFilterSignature,
} from '@/src/lib/project-types';
import { withTalentRoute } from '@/src/lib/route-guard';
import {
  decodeFiltersParam,
  encodeFiltersParam,
  feedFromFilters,
  filtersFromFeed,
} from '@/src/lib/saved-search';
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
import { ensureProjectTypesFresh, useProjectTypes } from '@/src/store/project-types';

// =============================================================================
// Talent Roles tab (ON-SET Phase 7, restyled for ON-SET 2 / T-02).
// -----------------------------------------------------------------------------
// Role-fit ranking with a Best match / Newest order, free-text search, a
// filter sheet and bookmark toggles. The bookmark in the title row opens
// Saved (app/saved.tsx, T-04). No bell here: it lives on Today only.
//
// The route file is still `explore.tsx` on purpose. Persisted
// `Notification.actionRoute` values point at /(tabs)/explore, and renaming
// the file would break every one of them. Phase 8 owns the nav restructure
// (Home / Search / Chat / Me) together with the deep-link aliases
// that make the rename safe — they are the same change and belong in the
// same phase. Only the visible label moves now.
//
// ON-SET 2 (T-04 / T-05): a narrowed feed offers "Save search" (T-05 sheet,
// filters carried as one encoded param), and opening a saved search lands
// here with `?savedFilters=…&savedName=…`, applied exactly, then cleared.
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
  const tabBar = useTabBarInset();
  const router = useRouter();
  const toast = useToast();

  const {
    tab: tabParam,
    savedFilters: savedFiltersParam,
    savedName: savedNameParam,
  } = useLocalSearchParams<{ tab?: string; savedFilters?: string; savedName?: string }>();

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
  // Saved count for the bookmark's label. Read on focus (Saved can change it),
  // then kept in step locally as bookmarks toggle.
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

  // Round 4 set 3 (§3.5): a project-type filter as this server takes it —
  // the list's key or group to a new server, the old enum to an old one.
  const projectTypes = useProjectTypes();
  const serverFilters = useMemo(
    () => projectTypeFilterForServer(filters, projectTypes.support, projectTypes.index),
    [filters, projectTypes.support, projectTypes.index],
  );

  const fetchPage = useCallback(
    (cursor?: string) =>
      listOpenRoles({
        limit: PAGE_SIZE,
        cursor,
        sort,
        ...(appliedQuery.length >= SEARCH_MIN_LENGTH ? { q: appliedQuery } : {}),
        ...serverFilters,
      }),
    [sort, appliedQuery, serverFilters],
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

  // When the server's answer about the project-type list changes what is
  // sent for the same picked filter (key → old value, say), the list on
  // screen and its cursor belong to the old query: start over, so a later
  // page never mixes the two.
  const sentTypePart = projectTypeFilterSignature(serverFilters);
  const pickedTypePart = projectTypeFilterSignature(filters);
  const lastTypeParts = useRef({ sent: sentTypePart, picked: pickedTypePart });
  useEffect(() => {
    const last = lastTypeParts.current;
    lastTypeParts.current = { sent: sentTypePart, picked: pickedTypePart };
    // A new pick restarts on its own (the sheet's onApply).
    if (last.sent !== sentTypePart && last.picked === pickedTypePart) restart();
  }, [sentTypePart, pickedTypePart, restart]);

  // Old deep link `/(tabs)/explore?tab=drafts`: saved roles are their own
  // screen now (T-04). Cleared after use, or every return to this tab would
  // push Saved again.
  useFocusEffect(
    useCallback(() => {
      if (tabParam !== 'drafts') return;
      router.setParams({ tab: '' });
      router.push('/saved' as never);
    }, [tabParam, router]),
  );

  // A saved search opened from Saved › Searches: apply its exact filters and
  // text, then clear the params so a later return to the tab keeps whatever
  // the talent changes next.
  useFocusEffect(
    useCallback(() => {
      if (!savedFiltersParam) return;
      const decoded = decodeFiltersParam(savedFiltersParam);
      router.setParams({ savedFilters: '', savedName: '' });
      if (!decoded) return;
      const state = feedFromFilters(decoded);
      if (debounceRef.current) clearTimeout(debounceRef.current);
      setFilters(state.filters);
      setQueryText(state.q);
      setAppliedQuery(state.q);
      restart();
      if (savedNameParam) {
        toast.showInfo(t('savedSearches.showing', { name: isolate(savedNameParam) }));
      }
    }, [savedFiltersParam, savedNameParam, router, restart, toast, t]),
  );

  /** T-05: save what the feed is showing now, said the way this server takes it. */
  const openSaveSearch = useCallback(() => {
    void (async () => {
      // As a project save does: a recent answer about the list decides the body.
      const types = await ensureProjectTypesFresh();
      const forServer = projectTypeFilterForServer(filters, types.support, types.index);
      const current = filtersFromFeed({ filters: forServer, q: appliedQuery });
      router.push({
        pathname: '/saved-searches/edit',
        params: { filters: encodeFiltersParam(current) },
      } as never);
    })();
  }, [filters, appliedQuery, router]);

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
   * The saved count, read on every focus: one `limit=1` request buys it, and
   * coming back from Saved may have changed it.
   */
  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      void listSavedRoles({ limit: 1 })
        .then((r) => {
          if (!cancelled && r.total !== null) setSavedCount(r.total);
        })
        // A count is not worth an error state. Staying null drops it.
        .catch(() => undefined);
      return () => {
        cancelled = true;
      };
    }, []),
  );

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
   */
  const onToggleSave = useCallback(
    async (role: DiscoverRoleView) => {
      const next = !role.savedByMe;

      setSavedCount((c) => (c === null ? c : Math.max(0, c + (next ? 1 : -1))));
      setLoad((prev) => {
        if (prev.status !== 'ready') return prev;
        return {
          ...prev,
          items: prev.items.map((i) =>
            i.id === role.id ? { ...i, savedByMe: next } : i,
          ),
        };
      });

      try {
        await (next ? saveRole(role.id) : unsaveRole(role.id));
      } catch (err) {
        setSavedCount((c) => (c === null ? c : Math.max(0, c + (next ? -1 : 1))));
        setLoad((prev) => {
          if (prev.status !== 'ready') return prev;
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
    [toast, t],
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
            bookmark opens the roles you saved (T-04). */}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[3] }}>
          <Text variant="largeTitle" accessibilityRole="header" style={{ flex: 1 }}>
            {t('search.title')}
          </Text>
          <BookmarkButton
            saved={false}
            label={
              savedCount !== null && savedCount > 0
                ? `${t('search.tabs.drafts')}, ${savedCount}`
                : t('search.tabs.drafts')
            }
            onPress={() => router.push('/saved' as never)}
          />
        </View>

        {/* The talent's applications and invitations live one step in
            (My applications), now that the bar has four tabs. */}
        <View style={{ flexDirection: 'row' }}>
          <Button
            label={t('applications.myTitle')}
            variant="ghost"
            size="sm"
            onPress={() => router.push('/my-applications' as never)}
          />
        </View>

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
          {filterCount > 0 || appliedQuery.length >= SEARCH_MIN_LENGTH ? (
            <Chip
              label={t('savedSearches.saveSearch')}
              size="sm"
              onPress={openSaveSearch}
              accessibilityLabel={t('savedSearches.saveSearchA11y')}
            />
          ) : null}
        </ScrollView>
      </Stack>
    ),
    // sortChip closes over sort/restart, both listed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [t, sort, queryText, filterCount, theme, restart, router, savedCount, onChangeQuery, lang, appliedQuery, openSaveSearch],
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
    filterCount > 0 || appliedQuery.length >= SEARCH_MIN_LENGTH;

  return (
    <ScreenShell underTabBar>
      <FlatList
        data={load.items}
        keyExtractor={(item) => item.id}
        renderItem={renderRow}
        keyboardShouldPersistTaps="handled"
        scrollIndicatorInsets={tabBar.scrollIndicatorInsets}
        contentContainerStyle={{
          paddingHorizontal: space[4],
          paddingTop: space[2],
          paddingBottom: space[16] + tabBar.overlap,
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
              <StateIllustration kind="next-scene" />
              <Text variant="title3" tone="primary" align="center">
                {isFiltered && filterCount === 0
                  ? t('search.emptyQuery', { query: isolate(appliedQuery) })
                  : isFiltered
                    ? t('search.emptyFiltered')
                    : t('explore.empty')}
              </Text>
              <Text variant="callout" tone="secondary" align="center">
                {isFiltered && filterCount === 0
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
              {/* Pilot T-03: zero results offer to save the search, so the
                  talent hears when a matching role is posted. */}
              {isFiltered ? (
                <Button
                  label={t('savedSearches.saveSearch')}
                  variant="ghost"
                  size="md"
                  onPress={openSaveSearch}
                  accessibilityLabel={t('savedSearches.saveSearchA11y')}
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

// ON-SET flat tab-screen chrome — plain theme.bg canvas + safe area. Stays
// above a floating tab bar (iOS, Android) unless `underTabBar`: the results list runs
// beneath the bar and insets its own content.
function ScreenShell({
  children,
  underTabBar = false,
}: {
  children?: ReactNode;
  underTabBar?: boolean;
}) {
  const theme = useTheme();
  const { overlap } = useTabBarInset();
  return (
    <View
      style={{ flex: 1, backgroundColor: theme.bg, paddingBottom: underTabBar ? 0 : overlap }}
    >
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
