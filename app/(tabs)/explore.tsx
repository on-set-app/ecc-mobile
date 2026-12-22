import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import {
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
  View,
} from 'react-native';

import {
  Button,
  Chip,
  KeyboardAvoider,
  RoundButton,
  ScreenHeader,
  ScreenShell,
  SearchField,
  Segment,
  Stack,
  Text,
  useToast,
} from '@/src/design/components';
import { BookmarkGlyph, FilterGlyph } from '@/src/design/icons/glyphs';
import { useTheme } from '@/src/design/theme';
import { radius, size, space } from '@/src/design/tokens';
import { useTabBarInset } from '@/src/design/use-tab-bar-inset';
import { roundButtonMetrics, RoundButtonSizes } from '@/src/lib/floating-chrome';
import { isolate } from '@/src/lib/bidi';
import { apiErrorCopy } from '@/src/lib/api-error-copy';
import {
  projectTypeFilterForServer,
  projectTypeFilterSignature,
} from '@/src/lib/project-types';
import { inPairs } from '@/src/lib/role-tile';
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
import { EmptyMessage } from '@/src/screens/my-application/rows';
import { RoleTile, TileGridRow } from '@/src/screens/search/RoleTile';
import { RoleFilterSheet, type RoleFilters } from '@/src/screens/search/RoleFilterSheet';
import { RolesSegmentList, type RolesSegmentKind } from '@/src/screens/search/RolesSegmentList';
import type { DiscoverRoleView } from '@/src/shared/dto/discovery';
import type { DiscoverSort } from '@/src/shared/enums';
import { ensureProjectTypesFresh, useProjectTypes } from '@/src/store/project-types';

// =============================================================================
// Talent Roles tab.
// -----------------------------------------------------------------------------
// The tab root's header (large title; Saved roles and Filters as round
// glass buttons), the search field, then All / Invited / Applied:
//   All      the open roles as tiles in two columns, ranked Best match or
//            Newest, narrowed by the search text and the filter sheet;
//            bookmark toggles on each tile.
//   Invited  the producers' invitations to apply (RolesSegmentList).
//   Applied  the roles applied to (RolesSegmentList).
// My applications and Invitations, the whole lists, sit one step in.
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

type RolesSegment = 'all' | RolesSegmentKind;

/** The filter count badge on the round Filters button. */
const COUNT_BADGE_SIZE = 18;
/** A round button's hit box: the empty slot Filters leaves off All. */
const ROUND_BUTTON_SLOT = roundButtonMetrics(RoundButtonSizes.Regular).hitBox;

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
  const [segment, setSegment] = useState<RolesSegment>('all');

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
  // Pending invitations, as the Invited segment last read them (no read of
  // its own): shown on the Invitations link once known.
  const [invitationCount, setInvitationCount] = useState<number | null>(null);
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

  const segmentRef = useRef<RolesSegment>(segment);
  const onSegmentChange = useCallback(
    (next: RolesSegment) => {
      segmentRef.current = next;
      setSegment(next);
      if (next !== 'all') return;
      // Back on All: apply what was typed in the other segments.
      const trimmed = queryText.trim();
      if (trimmed !== appliedQuery && (trimmed.length >= SEARCH_MIN_LENGTH || trimmed.length === 0)) {
        setAppliedQuery(trimmed);
        restart();
      }
    },
    [appliedQuery, queryText, restart],
  );

  const onChangeQuery = useCallback(
    (value: string) => {
      setQueryText(value);
      if (debounceRef.current) clearTimeout(debounceRef.current);
      // Invited and Applied narrow on the device as the text changes; the
      // All feed is not re-read behind them (it catches up on return).
      if (segmentRef.current !== 'all') return;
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

  const pairs = useMemo(() => (load.status === 'ready' ? inPairs(load.items) : []), [load]);

  const openRole = useCallback(
    (role: DiscoverRoleView) =>
      router.push({
        pathname: '/roles/[id]',
        params: { id: role.id, projectId: role.project.id },
      } as never),
    [router],
  );

  const renderRow = useCallback(
    ({ item }: ListRenderItemInfo<readonly [DiscoverRoleView] | readonly [DiscoverRoleView, DiscoverRoleView]>) => (
      <TileGridRow>
        {item.map((role) => (
          <RoleTile
            key={role.id}
            role={role}
            lang={lang}
            onToggleSave={onToggleSave}
            onPress={() => openRole(role)}
          />
        ))}
      </TileGridRow>
    ),
    [lang, openRole, onToggleSave],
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

  const savedLabel =
    savedCount !== null && savedCount > 0
      ? `${t('search.savedRoles')}, ${savedCount}`
      : t('search.savedRoles');
  const filtersLabel =
    filterCount > 0 ? t('search.filters.titleCount', { count: filterCount }) : t('search.filters.title');

  const header = (
    <Stack gap={3} style={{ marginBottom: space[4] }}>
      {/* Tab root: the large title, then Saved roles and Filters as round
          glass buttons. The bell lives on Today only. */}
      <ScreenHeader
        title={t('search.title')}
        actions={
          <>
            <RoundButton accessibilityLabel={savedLabel} onPress={() => router.push('/saved' as never)}>
              {({ color }) => <BookmarkGlyph size={size.icon} color={color} />}
            </RoundButton>
            {/* Filters narrow the All feed only, so the button is there only. */}
            {/* The slot keeps its size off All, so Saved does not shift. */}
            {segment === 'all' ? (
              <View>
                <RoundButton
                  accessibilityLabel={filtersLabel}
                  accessibilityState={{ selected: filterCount > 0 }}
                  onPress={() => setFiltersOpen(true)}
                >
                  {({ color }) => <FilterGlyph size={size.icon} color={color} />}
                </RoundButton>
                {/* Active filters show as a count, not by colour alone. */}
                {filterCount > 0 ? (
                  <View
                    pointerEvents="none"
                    importantForAccessibility="no-hide-descendants"
                    style={{
                      position: 'absolute',
                      top: 0,
                      end: 0,
                      minWidth: COUNT_BADGE_SIZE,
                      height: COUNT_BADGE_SIZE,
                      paddingHorizontal: space[1],
                      borderRadius: radius.pill,
                      backgroundColor: theme.accent,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Text variant="caption" compact tabular style={{ color: theme.accentContrast }}>
                      {filterCount}
                    </Text>
                  </View>
                ) : null}
              </View>
            ) : (
              <View style={{ width: ROUND_BUTTON_SLOT, height: ROUND_BUTTON_SLOT }} />
            )}
          </>
        }
      />

      <SearchField
        value={queryText}
        onChangeText={onChangeQuery}
        placeholder={t('search.placeholder')}
        clearLabel={t('search.clearSearch')}
      />

      <Segment<RolesSegment>
        value={segment}
        onChange={onSegmentChange}
        fullWidth
        options={[
          { value: 'all', label: t('applications.segment.all') },
          { value: 'invited', label: t('search.segment.invited') },
          { value: 'applied', label: t('search.segment.applied') },
        ]}
      />

      {/* The talent's applications and invitations, whole, one step in. */}
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <Button
          label={t('applications.myTitle')}
          variant="ghost"
          size="sm"
          onPress={() => router.push('/my-applications' as never)}
        />
        <Button
          label={
            invitationCount ? `${t('invitations.title')} · ${invitationCount}` : t('invitations.title')
          }
          variant="ghost"
          size="sm"
          onPress={() => router.push('/invitations' as never)}
        />
      </View>

      {/* The order of the grid, and saving what it shows. */}
      {segment === 'all' ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={{ marginHorizontal: -space[4] }}
          contentContainerStyle={{ paddingHorizontal: space[4], gap: space[2] }}
        >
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
      ) : null}
    </Stack>
  );

  const filterSheet = (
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
  );

  const contentStyle = {
    paddingHorizontal: space[4],
    paddingTop: space[2],
    paddingBottom: space[16] + tabBar.overlap,
  };

  // Invited / Applied: the talent's own lists, narrowed by the search text.
  if (segment !== 'all') {
    return (
      <ScreenShell underTabBar>
        <RolesSegmentList
          kind={segment}
          query={queryText}
          lang={lang}
          header={header}
          contentContainerStyle={contentStyle}
          scrollIndicatorInsets={tabBar.scrollIndicatorInsets}
          onInvitationCount={setInvitationCount}
        />
        {filterSheet}
      </ScreenShell>
    );
  }

  const isFiltered = filterCount > 0 || appliedQuery.length >= SEARCH_MIN_LENGTH;

  return (
    <ScreenShell underTabBar>
      {/* The keyboard rule (DESIGN.md, Keyboard): the list stays scrollable above the keyboard. */}
      <KeyboardAvoider>
      <FlatList
        data={pairs}
        keyExtractor={(pair) => pair[0].id}
        renderItem={renderRow}
        keyboardShouldPersistTaps="handled"
        scrollIndicatorInsets={tabBar.scrollIndicatorInsets}
        contentContainerStyle={contentStyle}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.text.secondary} />
        }
        onEndReached={() => void loadMore()}
        onEndReachedThreshold={END_REACHED_THRESHOLD}
        initialNumToRender={INITIAL_NUM_TO_RENDER}
        windowSize={WINDOW_SIZE}
        ItemSeparatorComponent={RowGap}
        ListHeaderComponent={header}
        ListEmptyComponent={
          load.status === 'loading' || load.status === 'idle' ? (
            <View style={{ paddingVertical: space[8], alignItems: 'center' }}>
              <ActivityIndicator color={theme.text.secondary} accessibilityLabel={t('common.loading')} />
            </View>
          ) : load.status === 'error' ? (
            <EmptyMessage title={t('explore.errorLoad')} body={load.message}>
              <Button
                label={t('explore.retry')}
                variant="secondary"
                size="md"
                onPress={() => {
                  setLoad({ status: 'loading' });
                  void refresh();
                }}
              />
            </EmptyMessage>
          ) : (
            <EmptyMessage
              illustrated
              title={
                isFiltered && filterCount === 0
                  ? t('search.emptyQuery', { query: isolate(appliedQuery) })
                  : isFiltered
                    ? t('search.emptyFiltered')
                    : t('explore.empty')
              }
              body={
                isFiltered && filterCount === 0
                  ? t('search.emptyQueryHint')
                  : isFiltered
                    ? t('search.emptyFilteredHint')
                    : t('explore.emptyHint')
              }
            >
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
              {/* Zero results offer to save the search, so the talent hears
                  when a matching role is posted. */}
              {isFiltered ? (
                <Button
                  label={t('savedSearches.saveSearch')}
                  variant="ghost"
                  size="md"
                  onPress={openSaveSearch}
                  accessibilityLabel={t('savedSearches.saveSearchA11y')}
                />
              ) : null}
            </EmptyMessage>
          )
        }
        ListFooterComponent={
          load.status === 'ready' ? (
            <>
              {loadingMore ? (
                <View style={{ paddingVertical: space[4], marginTop: space[3] }}>
                  <ActivityIndicator color={theme.text.secondary} />
                </View>
              ) : null}
              {/* Best match ranks within a bounded window. Saying so beats
                  letting the end of the window read as the end of the feed:
                  there ARE older open roles, they just weren't scored. */}
              {!loadingMore && load.truncated && !load.nextCursor ? (
                <View style={{ paddingVertical: space[5], paddingHorizontal: space[2] }}>
                  <Text variant="footnote" tone="secondary" align="center">
                    {t('search.truncated')}
                  </Text>
                </View>
              ) : null}
            </>
          ) : undefined
        }
      />
      </KeyboardAvoider>
      {filterSheet}
    </ScreenShell>
  );
}

function RowGap() {
  return <View style={{ height: space[3] }} />;
}

export default withTalentRoute(SearchScreen);
