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
  ChipRow,
  EmptyState,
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
  projectTypeFilterLabel,
  projectTypeFilterSignature,
} from '@/src/lib/project-types';
import { inPairs } from '@/src/lib/role-tile';
import { withTalentRoute } from '@/src/lib/route-guard';
import {
  listOpenRoles,
  listSavedRoles,
} from '@/src/lib/discovery-client';
import { RoleTile, TileGridRow } from '@/src/screens/search/RoleTile';
import { RoleFilterSheet } from '@/src/screens/search/RoleFilterSheet';
import { FilterSuggestions } from '@/src/screens/search/FilterSuggestions';
import { governorateLabel } from '@/src/lib/location-labels';
import {
  EMPTY_ROLE_FILTERS,
  appliedRoleSuggestionKeys,
  removeRoleFilterChip,
  roleFilterChips,
  toRoleQuery,
  withRoleSuggestion,
  type RoleFilterChip,
  type RoleFilterState,
} from '@/src/lib/role-search-filters';
import { roleCapsFor } from '@/src/lib/search-seams';
import { useSearchSupport } from '@/src/store/search-support';
import { categorySources, citySources, suggestFilters } from '@/src/lib/search-suggestions';
import { displayTalentCategory, offeredCategories, talentCategoryLabel } from '@/src/lib/talent-types';
import { FadingResult, RefreshingMark, useResultsFade } from '@/src/screens/search/ResultsRefresh';
import { RolesSegmentList, type RolesSegmentKind } from '@/src/screens/search/RolesSegmentList';
import type { DiscoverRoleView } from '@/src/shared/dto/discovery';
import type { DiscoverSort, TalentCategory } from '@/src/shared/enums';
import { useProjectTypes } from '@/src/store/project-types';

// =============================================================================
// Talent Roles tab.
// -----------------------------------------------------------------------------
// The tab root's header (large title; Saved roles and Filters as round
// glass buttons), the search field, then All / Invited / Applied:
//   All      the open roles as tiles in two columns, ranked Best match or
//            Newest (picked in the filter sheet), narrowed by the search
//            text and the filter sheet. Saving a role happens on its page.
//   Invited  the producers' invitations to apply (RolesSegmentList).
//   Applied  the roles applied to (RolesSegmentList).
// My applications and Invitations, the whole lists, sit one step in.
// The filters applied to All show under the search field as chips that
// remove themselves, then Clear filters (src/lib/role-search-filters.ts);
// typing a city or talent type offers it as a filter (search-suggestions).
// A new search or filter keeps the header and the tiles on screen: the
// tiles fade back with a small spinner in the header until the new ones
// land (ResultsRefresh). Only the first load shows a spinner alone.
//
// The route file is still `explore.tsx` on purpose. Persisted
// `Notification.actionRoute` values point at /(tabs)/explore, and renaming
// the file would break every one of them. Phase 8 owns the nav restructure
// (Home / Search / Chat / Me) together with the deep-link aliases
// that make the rename safe — they are the same change and belong in the
// same phase. Only the visible label moves now.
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

  const { tab: tabParam } = useLocalSearchParams<{ tab?: string }>();

  const [sort, setSort] = useState<DiscoverSort>('MATCH');
  const [queryText, setQueryText] = useState('');
  const [appliedQuery, setAppliedQuery] = useState('');
  const [filters, setFilters] = useState<RoleFilterState>(EMPTY_ROLE_FILTERS);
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
  // Saved count for the bookmark's label. Read on focus (Saved and the role
  // page can change it).
  const [savedCount, setSavedCount] = useState<number | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  // A new search or filter is loading over the tiles on screen.
  const [reloading, setReloading] = useState(false);
  const tilesOpacity = useResultsFade(reloading);
  const toast = useToast();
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

  // What the server takes of the search plan (src/lib/search-seams.ts).
  // The talent count probe answers for roles too (one backend release); the
  // feed never waits on it, only the new sheet rows do.
  const searchSupport = useSearchSupport();
  const caps = useMemo(() => roleCapsFor(searchSupport), [searchSupport]);
  // Applied filters, one chip each under the search field; the Filters
  // button's count is the same number.
  const chips = useMemo(() => roleFilterChips(filters, caps), [filters, caps]);
  const filterCount = chips.length;

  // Round 4 set 3 (§3.5): a project-type filter as this server takes it —
  // the list's key or group to a new server, the old enum to an old one.
  const projectTypes = useProjectTypes();
  const serverFilters = useMemo(
    () => projectTypeFilterForServer(toRoleQuery(filters, caps), projectTypes.support, projectTypes.index),
    [filters, caps, projectTypes.support, projectTypes.index],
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
      setReloading(false);
      setLoad({
        status: 'ready',
        items: result.items,
        nextCursor: result.nextCursor,
        truncated: result.truncated,
      });
      setReloading(false);
      hasLoadedRef.current = true;
    } catch (err) {
      if (seq !== requestSeq.current) return;
      setReloading(false);
      // First-load errors surface; later ones keep the list on screen, say
      // the new search failed and let the user pull again.
      const message = apiErrorCopy(err, t, { fallbackKey: 'explore.errorLoad' });
      if (!hasLoadedRef.current) setLoad({ status: 'error', message });
      else toast.showError(message);
    }
  }, [fetchPage, t, toast]);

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
    // The cursor belongs to the search that made it: not while a new one loads.
    if (reloading) return;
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
  }, [load, fetchPage, reloading]);

  /**
   * Re-run the query from scratch. Safe to call when nothing actually
   * changed — the reloadKey bump guarantees the fetch that clears the
   * spinner this sets. A list already on screen stays there, under the
   * small spinner, until the new answer swaps in; with nothing on screen
   * yet, the list's own spinner shows.
   */
  const restart = useCallback(() => {
    // Tiles on screen stay, faded, until the new ones land.
    if (hasLoadedRef.current) setReloading(true);
    else setLoad({ status: 'loading' });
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

  // The search box's city and talent type suggestions (the same matcher as
  // Talent's); a tap adds the filter as a chip and clears the text.
  const suggestionSources = useMemo(() => {
    const en = i18n.getFixedT('en');
    const ar = i18n.getFixedT('ar');
    return [
      ...citySources(),
      ...categorySources(offeredCategories('unknown', []), (c) => ({
        en: talentCategoryLabel(en, c),
        ar: talentCategoryLabel(ar, c),
      })),
    ];
  }, [i18n]);
  const suggestions = useMemo(
    () =>
      segment === 'all' ? suggestFilters(queryText, suggestionSources, appliedRoleSuggestionKeys(filters)) : [],
    [segment, queryText, suggestionSources, filters],
  );
  const applyRoleFilters = useCallback(
    (next: RoleFilterState) => {
      setFilters(next);
      restart();
    },
    [restart],
  );
  const pickSuggestion = useCallback(
    (suggestion: Parameters<typeof withRoleSuggestion>[1]) => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
      setQueryText('');
      setAppliedQuery('');
      applyRoleFilters(withRoleSuggestion(filters, suggestion, caps.multiValue));
    },
    [applyRoleFilters, filters, caps.multiValue],
  );
  const chipLabel = useCallback(
    (chip: RoleFilterChip): string => {
      switch (chip.kind) {
        case 'fitsMe':
          return t('search.filters.fitsMeChip');
        case 'governorate':
          return governorateLabel(chip.value ?? '', lang);
        case 'category':
          return talentCategoryLabel(t, displayTalentCategory(chip.value as TalentCategory));
        case 'payStatus':
          return t(`projects.role.payStatus.${chip.value}`, { defaultValue: chip.value });
        case 'projectType':
          return (
            projectTypeFilterLabel(filters, projectTypes.taxonomy, projectTypes.index, lang, t) ??
            t('search.filters.projectType')
          );
      }
    },
    [t, lang, filters, projectTypes.taxonomy, projectTypes.index],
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
          <FadingResult key={role.id} opacity={tilesOpacity}>
            <RoleTile role={role} lang={lang} onPress={() => openRole(role)} />
          </FadingResult>
        ))}
      </TileGridRow>
    ),
    [lang, openRole, tilesOpacity],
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
            {reloading && segment === 'all' ? <RefreshingMark label={t('common.loading')} /> : null}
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
      <FilterSuggestions suggestions={suggestions} lang={lang} onPick={pickSuggestion} />

      {/* The filters applied to the All feed, each a chip that removes
          itself, then Clear filters (the way Talent shows its own). */}
      {segment === 'all' && chips.length > 0 ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          style={{ marginHorizontal: -space[4] }}
          contentContainerStyle={{ paddingHorizontal: space[4], gap: space[2] }}
        >
          <ChipRow wrap={false}>
            {chips.map((chip) => {
              const label = chipLabel(chip);
              return (
                <Chip
                  key={chip.key}
                  label={label}
                  selected
                  onPress={() => applyRoleFilters(removeRoleFilterChip(filters, chip))}
                  accessibilityLabel={t('discover.filters.removeA11y', { label })}
                />
              );
            })}
            <Chip label={t('search.clearFilters')} onPress={() => applyRoleFilters(EMPTY_ROLE_FILTERS)} />
          </ChipRow>
        </ScrollView>
      ) : null}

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

      {/* The talent's applications and invitations, whole, one step in.
          Between them, while a changed search or filter is read, a small
          spinner: the list below stays until the answer swaps in. */}
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <Button
          label={t('search.myApplicationsLink')}
          accessibilityLabel={t('applications.myTitle')}
          variant="ghost"
          size="sm"
          onPress={() => router.push('/my-applications' as never)}
        />
        <Button
          label={t('invitations.title')}
          variant="ghost"
          size="sm"
          onPress={() => router.push('/invitations' as never)}
        />
      </View>

    </Stack>
  );

  const filterSheet = (
    <RoleFilterSheet
      visible={filtersOpen}
      initial={filters}
      initialSort={sort}
      caps={caps}
      onCancel={() => setFiltersOpen(false)}
      onApply={(next, nextSort) => {
        setFiltersOpen(false);
        setFilters(next);
        setSort(nextSort);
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
          // Nothing on screen to keep while a changed query is read: the
          // spinner, not the last query's empty line.
          load.status === 'loading' || load.status === 'idle' || reloading ? (
            <View style={{ paddingVertical: space[8], alignItems: 'center' }}>
              <ActivityIndicator color={theme.text.secondary} accessibilityLabel={t('common.loading')} />
            </View>
          ) : load.status === 'error' ? (
            <EmptyState
              message={load.message}
              action={{
                label: t('explore.retry'),
                onPress: () => {
                  setLoad({ status: 'loading' });
                  void refresh();
                },
              }}
            />
          ) : (
            // Saving a search that found nothing stays in the header's chips.
            <EmptyState
              message={
                isFiltered && filterCount === 0
                  ? t('search.emptyQuery', { query: isolate(appliedQuery) })
                  : isFiltered
                    ? t('search.emptyFiltered')
                    : t('explore.empty')
              }
              action={
                isFiltered
                  ? {
                      label: filterCount === 0 ? t('search.clearSearch') : t('search.clearFilters'),
                      onPress: () => {
                        setFilters(EMPTY_ROLE_FILTERS);
                        setQueryText('');
                        setAppliedQuery('');
                        restart();
                      },
                    }
                  : undefined
              }
            />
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
