import { useFocusEffect, useRouter } from 'expo-router';
import {
  type ReactElement,
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import {
  ActivityIndicator,
  FlatList,
  type ListRenderItemInfo,
  RefreshControl,
  ScrollView,
  useWindowDimensions,
  View,
} from 'react-native';

import { IconSymbol } from '@/components/ui/icon-symbol';
import {
  Chip,
  EmptyState,
  KeyboardAvoider,
  RoundButton,
  ScreenHeader,
  ScreenShell,
  SearchField,
  Segment,
  Stack,
  useToast,
} from '@/src/design/components';
import { BookmarkGlyph } from '@/src/design/icons/glyphs';
import { useTheme } from '@/src/design/theme';
import { space } from '@/src/design/tokens';
import { useTabBarInset } from '@/src/design/use-tab-bar-inset';
import { ApiError } from '@/src/lib/api';
import { searchRowReel, talentGridCardWidth, talentGridColumns } from '@/src/lib/talent-card';
import { searchTalent } from '@/src/lib/talent-client';
import { isStaleSearchCursor } from '@/src/lib/talent-search-cursor';
import { PROFILE_LOAD_ERROR_CODES } from '@/src/lib/profile-load-error';
import { talentNameQuery } from '@/src/lib/talent-name-query';
import { talentProfileHref } from '@/src/lib/talent-profile-route';
import { talentCategoryLabel } from '@/src/lib/talent-types';
import { useDebouncedValue } from '@/src/lib/use-debounced-value';
import { verificationGateRoute } from '@/src/lib/verification-gate';
import {
  TalentSearchFilterSheet,
  type TalentSearchFilters,
} from '@/src/screens/TalentSearchFilterSheet';
import type { TalentSearchRow } from '@/src/shared/dto/talent';
import { ANY_MODELING_CATEGORY, Roles, type TalentCategory } from '@/src/shared/enums';
import { TalentCard } from '@/src/screens/search/TalentCard';
import { FadingResult, RefreshingMark, useResultsFade } from '@/src/screens/search/ResultsRefresh';
import { useSession } from '@/src/store/session';

// =============================================================================
// Talent — producer-side talent browse (Talent Search Sprint, Phase 3; the
// route stays `discover`). ON-SET 2 (R-20): large title "Talent", one chip
// row (Filters + the applied filters), then a two-column headshot grid.
// Round 4 E2: the grid uses "Talent card — A" (src/screens/search/
// TalentCard.tsx) and drops to one column at accessibility text sizes.
// UI/UX step 4b: the header is drawn in the page, with round Saved talent
// and Filters buttons; the applied filters sit under the search field as
// chips that remove themselves when tapped.
// -----------------------------------------------------------------------------
// Producer-only tab. Calls GET /v1/talents (PRODUCER-gated) which returns a
// cursor-paginated list of compact TalentSearchRow shapes sorted by
// lastActiveAt DESC. Locked state shown when the producer hasn't yet had
// their first project approved (canSearchTalent=false → 403 with code
// PRODUCER_NOT_APPROVED_FOR_SEARCH): the design's empty card, whose gold
// link routes them to publish. The design's All / Actor / Model /
// Commercial segment sits under the search field (the category filter).
//
// Filters land in Phase 4. v1 ships unfiltered chronological-by-active list.
// 2026-11-09: a name search field above the filters (GET /v1/talents?q=).
// Typing keeps the current grid on screen until the new results land, and
// only the newest request may paint, so fast typing never flashes or
// shows an older query's results.
// A new filter (a type tab, the sheet, a chip removed, filters cleared)
// keeps the title, search, tabs, chips and the current grid in place: the
// grid fades back with a small spinner in the header until the new results
// land (ResultsRefresh). Only the first load shows a spinner alone.
// =============================================================================

// Backend error code → mobile state. Named so a typo at the comparison
// site is impossible; shared with the talent profile's gate.
const ERR_NOT_APPROVED = PROFILE_LOAD_ERROR_CODES.ProducerNotApprovedForSearch;

const PAGE_SIZE = 20;
/** Wait this long after the last keystroke before searching. */
const SEARCH_DEBOUNCE_MS = 300;
// FlatList virtualization tuning — start paginating well before the user
// hits the bottom, and keep the mounted window small.
const END_REACHED_THRESHOLD = 0.4;
const INITIAL_NUM_TO_RENDER = 8;
const WINDOW_SIZE = 7;
/** Side gutter and the gap between grid columns. */
const GRID_GUTTER = space[4];
const GRID_GAP = space[3];
/** The round header buttons' glyph size. */
const HEADER_GLYPH_SIZE = 22;

type Load =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'locked' }
  /** A verification gate (src/lib/verification-gate): where it leads. */
  | { status: 'gated'; route: string }
  | { status: 'error'; message: string }
  | { status: 'ready'; items: TalentSearchRow[]; nextCursor: string | null };

export default function DiscoverScreen() {
  const { t, i18n } = useTranslation();
  const lang: 'en' | 'ar' = i18n.language === 'en' ? 'en' : 'ar';
  const theme = useTheme(lang);
  const tabBar = useTabBarInset();
  const { width: windowWidth, fontScale } = useWindowDimensions();
  const columns = talentGridColumns(fontScale);
  const cardWidth = talentGridCardWidth({
    windowWidth,
    columns,
    gutter: GRID_GUTTER,
    gap: GRID_GAP,
  });
  const router = useRouter();
  const session = useSession();
  const toast = useToast();
  // Producer-only screen. The Discover tab is hidden for talents via
  // tabBarItemStyle, but a deep-link (push notification, external URL,
  // dev menu) could still land a talent here. Bounce them home rather
  // than burning a backend round-trip and showing a generic 403 error.
  const isProducer =
    session.status === 'signed-in' && session.pair.user.role === Roles.PRODUCER;
  useEffect(() => {
    if (session.status === 'signed-in' && !isProducer) {
      router.replace('/' as never);
    }
  }, [session.status, isProducer, router]);

  const [load, setLoad] = useState<Load>({ status: 'idle' });
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [filters, setFilters] = useState<TalentSearchFilters>({});
  const [filterSheetOpen, setFilterSheetOpen] = useState(false);
  // New filters are loading over the results on screen.
  const [refreshingResults, setRefreshingResults] = useState(false);
  const resultsOpacity = useResultsFade(refreshingResults);
  const [searchText, setSearchText] = useState('');
  const nameQuery = talentNameQuery(useDebouncedValue(searchText, SEARCH_DEBOUNCE_MS));
  const hasLoadedRef = useRef(false);
  // Only the newest search may paint (responses can land out of order).
  const requestSeqRef = useRef(0);
  // The search (by requestSeqRef) that already restarted after a stale
  // cursor: a second refusal falls back to the silent failure below.
  const restartedSeqRef = useRef(-1);
  // Synchronous in-flight guard for pagination — useState read in onScroll
  // is subject to stale closures, so we keep the lock in a ref.
  const loadingMoreRef = useRef(false);

  // `quiet`: a restart the user didn't ask for (a stale page cursor) fails
  // silently like any page failure, without the search-failed toast.
  const refresh = useCallback(async (options: { quiet?: boolean } = {}) => {
    const seq = ++requestSeqRef.current;
    try {
      const result = await searchTalent({ ...filters, q: nameQuery, limit: PAGE_SIZE });
      if (seq !== requestSeqRef.current) return;
      setRefreshingResults(false);
      setLoad({
        status: 'ready',
        items: result.items,
        nextCursor: result.nextCursor,
      });
      hasLoadedRef.current = true;
    } catch (err) {
      if (seq !== requestSeqRef.current) return;
      setRefreshingResults(false);
      // Locked state — surface explanation, not error toast.
      if (err instanceof ApiError && err.code === ERR_NOT_APPROVED) {
        setLoad({ status: 'locked' });
        hasLoadedRef.current = true;
        return;
      }
      // Verification is not part of sign-up: a producer can meet the gate
      // here, and is led to verification instead of an error.
      const gate = verificationGateRoute(err);
      if (gate) {
        setLoad({ status: 'gated', route: gate });
        hasLoadedRef.current = true;
        return;
      }
      if (!hasLoadedRef.current) {
        const message =
          err instanceof ApiError
            ? err.message
            : t('discover.errors.load', {
                defaultValue: 'Could not load talents.',
              });
        setLoad({ status: 'error', message });
        return;
      }
      if (options.quiet) return;
      // The grid still shows the previous results; say this search failed
      // rather than let them pass for its answer. The field stays put.
      toast.showError(t('discover.errors.search'));
    }
  }, [filters, nameQuery, t, toast]);

  // The focus effect reads the latest refresh through a ref, so a new
  // search (which changes refresh) fetches once, from the effect below,
  // not a second time from here.
  const refreshRef = useRef(refresh);
  useEffect(() => {
    refreshRef.current = refresh;
  }, [refresh]);

  useFocusEffect(
    useCallback(() => {
      // Drive the loading state from hasLoadedRef rather than load.status
      // so re-renders triggered by setLoad don't re-fire this effect and
      // double-fetch — `load.status` was previously in the dep array and
      // changed inside the effect body, creating a re-fire loop on retry.
      if (!hasLoadedRef.current) setLoad({ status: 'loading' });
      void refreshRef.current();
    }, []),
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
    // A newer search started after this page was asked for: drop the page.
    const seqAtStart = requestSeqRef.current;
    try {
      const result = await searchTalent({
        ...filters,
        q: nameQuery,
        cursor,
        limit: PAGE_SIZE,
      });
      if (seqAtStart !== requestSeqRef.current) return;
      setLoad((prev) => {
        if (prev.status !== 'ready' || prev.nextCursor !== cursor) return prev;
        // Append + dedupe by id — a refresh racing a page fetch (or a talent
        // shifting pages as ranking changes) must not double-render.
        const seen = new Set(prev.items.map((item) => item.id));
        return {
          status: 'ready',
          items: [
            ...prev.items,
            ...result.items.filter((item) => !seen.has(item.id)),
          ],
          nextCursor: result.nextCursor,
        };
      });
    } catch (err) {
      // A cursor from before ready-first ranking is refused once: start
      // this search again from page 1, quietly, once per search.
      if (
        seqAtStart === requestSeqRef.current &&
        restartedSeqRef.current !== seqAtStart &&
        isStaleSearchCursor(err, cursor)
      ) {
        // Drop the refused cursor so onEndReached can't ask for it again
        // while page 1 loads.
        setLoad((prev) => (prev.status === 'ready' ? { ...prev, nextCursor: null } : prev));
        void refresh({ quiet: true });
        restartedSeqRef.current = requestSeqRef.current;
      }
      // Otherwise silent: the user can pull to refresh to recover.
    } finally {
      loadingMoreRef.current = false;
      setLoadingMore(false);
    }
  }, [load, filters, nameQuery, refresh]);

  // New filters refetch (the effect below). Once results are on screen they
  // stay, faded, until the new ones land; a failure keeps them and says so
  // (the search-failed toast). Before the first results, the spinner.
  const applyFilters = useCallback((next: TalentSearchFilters) => {
    setFilters(next);
    setFilterSheetOpen(false);
    if (hasLoadedRef.current) setRefreshingResults(true);
    else setLoad({ status: 'loading' });
  }, []);

  // Re-run refresh when filters or the name search actually change.
  useEffect(() => {
    if (Object.keys(filters).length === 0 && !nameQuery && !hasLoadedRef.current) return;
    void refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filters, nameQuery]);

  const renderTalentCard = useCallback(
    ({ item }: ListRenderItemInfo<TalentSearchRow>) => (
      <FadingResult opacity={resultsOpacity}>
      <TalentCard
        row={item}
        reel={searchRowReel(item)}
        filterCategory={filters.category}
        width={cardWidth}
        singleColumn={columns === 1}
        onPress={() =>
          router.push(talentProfileHref(item.id) as never)
        }
      />
      </FadingResult>
    ),
    [router, filters.category, cardWidth, columns, resultsOpacity],
  );

  const filterCount = activeFilterCount(filters);

  if (load.status === 'loading' || load.status === 'idle') {
    return (
      <ScreenShell>
        <TalentHeader />
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator color={theme.text.secondary} />
        </View>
      </ScreenShell>
    );
  }

  // Gated (the design draws no locked state): the design's empty card, one
  // sentence and one gold text link to the way in.
  if (load.status === 'locked' || load.status === 'gated') {
    const gate = load.status === 'gated' ? load.route : null;
    return (
      <ScreenShell>
        <TalentHeader />
        <EmptyState
          message={gate ? t('setup.gate.discoverBody') : t('discover.locked.body')}
          action={{
            label: gate ? t('setup.gate.cta') : t('discover.locked.cta'),
            onPress: () => router.push((gate ?? '/projects/new') as never),
          }}
          style={{ marginHorizontal: space[4], marginTop: space[2] }}
        />
      </ScreenShell>
    );
  }

  if (load.status === 'error') {
    return (
      <ScreenShell>
        <TalentHeader />
        <EmptyState
          message={load.message}
          action={{
            label: t('discover.errors.retry'),
            onPress: () => {
              setLoad({ status: 'loading' });
              void refresh();
            },
          }}
          style={{ marginHorizontal: space[4] }}
        />
      </ScreenShell>
    );
  }

  return (
    <ScreenShell underTabBar>
      {/* The keyboard rule (DESIGN.md, Keyboard): the list stays scrollable above the keyboard. */}
      <KeyboardAvoider>
      <FlatList
        // numColumns cannot change on a mounted list; the key remounts it
        // when the text size moves the grid between one and two columns.
        // Tradeoff: the remount drops the scroll position (back to the top)
        // and re-renders the loaded cards, but the data, cursor and filters
        // live in this screen's state and stay. It happens only when the
        // person crosses the accessibility text-size threshold, which is
        // rare, so that beats keeping two lists mounted or a manual grid.
        key={`talent-grid-${columns}`}
        data={load.items}
        keyExtractor={(item) => item.id}
        renderItem={renderTalentCard}
        keyboardShouldPersistTaps="handled"
        numColumns={columns}
        columnWrapperStyle={columns > 1 ? { gap: GRID_GAP } : undefined}
        scrollIndicatorInsets={tabBar.scrollIndicatorInsets}
        contentContainerStyle={{
          paddingHorizontal: GRID_GUTTER,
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
        ListHeaderComponent={
          <Stack gap={3} style={{ marginBottom: space[4] }}>
            <TalentHeader
              inset={false}
              filterCount={filterCount}
              onFilters={() => setFilterSheetOpen(true)}
              refreshing={refreshingResults}
            />
            <SearchField
              value={searchText}
              onChangeText={setSearchText}
              placeholder={t('discover.search.placeholder')}
              clearLabel={t('discover.search.clear')}
            />
            {/* The design's talent types: All, Actor, Model (any modeling
                type) and Commercial. The same filter as the sheet's
                category; a category the segment does not name leaves no
                segment selected. */}
            <Segment<TalentTypeSegment>
              value={segmentOf(filters.category)}
              onChange={(value) => {
                const next = { ...filters };
                if (value === ALL_TYPES) delete next.category;
                else next.category = value;
                applyFilters(next);
              }}
              options={TALENT_TYPE_SEGMENTS.map((value) => ({
                value,
                label:
                  value === ALL_TYPES ? t('discover.types.all') : t(`discover.types.${value}`),
              }))}
            />
            {/* The applied filters: each is a selected chip that removes
                itself when tapped. The header's round Filters opens the
                sheet. */}
            {filterCount > 0 ? (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                style={{ marginHorizontal: -space[4] }}
                contentContainerStyle={{ paddingHorizontal: space[4], gap: space[2] }}
              >
                <FilterChips filters={filters} onChange={applyFilters} t={t} />
              </ScrollView>
            ) : null}
          </Stack>
        }
        ListEmptyComponent={
          nameQuery ? (
            <EmptyState
              message={t('discover.empty.noNameMatch')}
              action={{ label: t('discover.search.clear'), onPress: () => setSearchText('') }}
            />
          ) : filterCount > 0 ? (
            <EmptyState
              message={t('discover.empty.noResults')}
              action={{ label: t('discover.empty.clearFilters'), onPress: () => applyFilters({}) }}
            />
          ) : (
            <EmptyState message={t('discover.empty.noTalents')} />
          )
        }
        ListFooterComponent={
          loadingMore ? (
            <View style={{ paddingVertical: space[4], marginTop: space[3] }}>
              <ActivityIndicator color={theme.text.secondary} />
            </View>
          ) : undefined
        }
      />
      </KeyboardAvoider>
      <TalentSearchFilterSheet
        visible={filterSheetOpen}
        initial={filters}
        onApply={applyFilters}
        onCancel={() => setFilterSheetOpen(false)}
      />
    </ScreenShell>
  );
}

// =============================================================================

/** The design's type segment over Talent search. */
const ALL_TYPES = 'ALL' as const;
const TALENT_TYPE_SEGMENTS = [ALL_TYPES, 'ACTOR', ANY_MODELING_CATEGORY, 'COMMERCIAL_TALENT'] as const;
type TalentTypeSegment = (typeof TALENT_TYPE_SEGMENTS)[number];

function segmentOf(category: TalentCategory | undefined): TalentTypeSegment | null {
  if (!category) return ALL_TYPES;
  return (TALENT_TYPE_SEGMENTS as readonly string[]).includes(category) ? (category as TalentTypeSegment) : null;
}

// Row separator between grid rows.
function RowGap() {
  return <View style={{ height: space[5] }} />;
}

function activeFilterCount(filters: TalentSearchFilters): number {
  return [
    filters.category,
    filters.gender,
    filters.governorate,
    filters.ageMin,
    filters.ageMax,
    filters.openToTravel,
  ].filter((v) => v !== undefined).length;
}

// A component, not a render helper: the remove handler resets a ref, and
// a function called during the parent's render may not carry one.
function FilterChips({
  filters,
  onChange,
  t,
}: {
  filters: TalentSearchFilters;
  onChange: (next: TalentSearchFilters) => void;
  t: TFunction;
}): ReactElement {
  const chips: ReactElement[] = [];
  // An applied filter is a selected (ink) chip; tapping it removes it.
  const chip = (key: string, label: string, removeKey: keyof TalentSearchFilters) => (
    <Chip
      key={key}
      label={label}
      selected
      onPress={() => {
        const next = { ...filters };
        delete next[removeKey];
        onChange(next);
      }}
      accessibilityLabel={t('discover.filters.removeA11y', {
        defaultValue: 'Remove filter {{label}}',
        label,
      })}
    />
  );
  if (filters.category)
    chips.push(
      chip(
        'cat',
        talentCategoryLabel(t, filters.category),
        'category',
      ),
    );
  if (filters.gender)
    chips.push(
      chip(
        'g',
        t(`projects.role.genderOptions.${filters.gender}`, {
          defaultValue: filters.gender,
        }),
        'gender',
      ),
    );
  if (filters.governorate) chips.push(chip('gov', filters.governorate, 'governorate'));
  if (filters.ageMin !== undefined)
    chips.push(chip('amin', t('discover.filters.ageFromChip', { defaultValue: 'From {{age}}', age: filters.ageMin }), 'ageMin'));
  if (filters.ageMax !== undefined)
    chips.push(chip('amax', t('discover.filters.ageToChip', { defaultValue: 'Up to {{age}}', age: filters.ageMax }), 'ageMax'));
  if (filters.openToTravel)
    chips.push(
      chip(
        'tr',
        t('discover.filters.openToTravel', { defaultValue: 'Open to travel' }),
        'openToTravel',
      ),
    );
  return <>{chips}</>;
}

// =============================================================================

/**
 * The tab's header drawn in the page: the large title leading, then round
 * Saved talent and, once results can be filtered, round Filters. No bell: it
 * lives on Projects only. Saved shows in every state, since a producer can
 * save from any profile they open, not only from this grid.
 */
function TalentHeader({
  inset = true,
  filterCount = 0,
  onFilters,
  refreshing = false,
}: {
  inset?: boolean;
  filterCount?: number;
  onFilters?: () => void;
  /** New results are loading over the ones on screen. */
  refreshing?: boolean;
}) {
  const { t } = useTranslation();
  const router = useRouter();
  return (
    <ScreenHeader
      title={t('discover.title', { defaultValue: 'Talent' })}
      style={{ paddingHorizontal: inset ? space[4] : 0, paddingTop: space[2] }}
      actions={
        <>
          {refreshing ? <RefreshingMark label={t('common.loading')} /> : null}
          {/* Opens a screen, not a toggle: no selected state. */}
          <RoundButton
            accessibilityLabel={t('talentSaved.list.title')}
            onPress={() => router.push('/saved-talent' as never)}
          >
            {({ color }) => <BookmarkGlyph size={HEADER_GLYPH_SIZE} color={color} />}
          </RoundButton>
          {onFilters ? (
            <RoundButton
              accessibilityLabel={
                filterCount > 0
                  ? t('discover.filters.openCountA11y', { count: filterCount })
                  : t('discover.filters.openA11y')
              }
              onPress={onFilters}
            >
              {({ color }) => (
                <IconSymbol name="line.3.horizontal.decrease" size={HEADER_GLYPH_SIZE} color={color} />
              )}
            </RoundButton>
          ) : null}
        </>
      }
    />
  );
}
