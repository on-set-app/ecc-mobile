import { useFocusEffect, useRouter } from 'expo-router';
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
  useWindowDimensions,
  View,
} from 'react-native';

import { IconSymbol } from '@/components/ui/icon-symbol';
import {
  Button,
  Chip,
  ChipRow,
  EmptyState,
  KeyboardAvoider,
  NativeHeader,
  ScreenShell,
  SearchField,
  Segment,
  Stack,
  TabRootScroll,
  Text,
  useToast,
} from '@/src/design/components';
import { BookmarkGlyph } from '@/src/design/icons/glyphs';
import { useTheme } from '@/src/design/theme';
import { space } from '@/src/design/tokens';
import { ApiError } from '@/src/lib/api';
import { formatCalendarDay } from '@/src/lib/calendar-days';
import { joinList } from '@/src/lib/date-format';
import { talentCapsFor } from '@/src/lib/search-seams';
import { noteCountRouteMissing, useSearchSupport } from '@/src/store/search-support';
import { displaySkill } from '@/src/lib/skill-labels';
import { searchRowReel, talentGridCardWidth, talentGridColumns } from '@/src/lib/talent-card';
import { countTalent, searchTalent } from '@/src/lib/talent-client';
import {
  EMPTY_TALENT_FILTERS,
  clearTalentFilters,
  readTalentSearchCount,
  removeTalentFilterChip,
  rowMissing,
  splitMaybeRows,
  talentChipLabel,
  talentFilterChips,
  toTalentSearchQuery,
  type TalentFilterChip,
  type DropSuggestion,
  type TalentFilterState,
} from '@/src/lib/talent-search-filters';
import { isStaleSearchCursor } from '@/src/lib/talent-search-cursor';
import { PROFILE_LOAD_ERROR_CODES } from '@/src/lib/profile-load-error';
import { talentNameQuery } from '@/src/lib/talent-name-query';
import { talentProfileHref } from '@/src/lib/talent-profile-route';
import { useDebouncedValue } from '@/src/lib/use-debounced-value';
import { verificationGateRoute } from '@/src/lib/verification-gate';
import { TalentSearchFilterSheet } from '@/src/screens/TalentSearchFilterSheet';
import type { TalentSearchRow } from '@/src/shared/dto/talent';
import { ANY_MODELING_CATEGORY, Roles, type TalentCategory } from '@/src/shared/enums';
import { TalentCard } from '@/src/screens/search/TalentCard';
import { FadingResult, RefreshingMark, useResultsFade } from '@/src/screens/search/ResultsRefresh';
import { useSession } from '@/src/store/session';
import { useSkillTaxonomy } from '@/src/store/skill-taxonomy';
import { FilterSuggestions } from '@/src/screens/search/FilterSuggestions';
import { languageDialectGroups } from '@/src/lib/search-options';
import {
  appliedSuggestionKeys,
  categorySources,
  citySources,
  skillLanguageSources,
  suggestFilters,
  withTalentSuggestion,
} from '@/src/lib/search-suggestions';
import { SKILL_AUDIENCES } from '@/src/lib/skill-search';
import { offeredCategories, talentCategoryLabel } from '@/src/lib/talent-types';
import { pickableGroups } from '@/src/shared/taxonomy/skill-taxonomy';

// =============================================================================
// Talent — producer-side talent browse (Talent Search Sprint, Phase 3; the
// route stays `discover`). ON-SET 2 (R-20): large title "Talent", one chip
// row (Filters + the applied filters), then a two-column headshot grid.
// Round 4 E2: the grid uses "Talent card — A" (src/screens/search/
// TalentCard.tsx) and drops to one column at accessibility text sizes.
// UI/UX step 4b: the tab's native bar, with Saved talent and Filters as bar
// items; the applied filters sit under the search field as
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
// Search plan (b): the field also suggests the filters the words could
// mean (skills, cities, talent types) and a tap turns one into a chip.
// A new filter (a type tab, the sheet, a chip removed, filters cleared)
// keeps the title, search, tabs, chips and the current grid in place: the
// grid fades back with a small spinner in the header until the new results
// land (ResultsRefresh). Only the first load shows a spinner alone.
// The approved search plan: the filters live in one TalentFilterState
// (src/lib/talent-search-filters.ts), sent as the server takes them; each
// applied filter is a chip under the search field (the city in the
// reader's language), with "Clear filters" last. No results names a filter
// to drop when the server suggests one; "Might also fit" follows the exact
// matches when the server sends near matches. Both are seams: today's
// server sends neither, and the screen shows the plain empty state.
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
  | {
      status: 'ready';
      items: TalentSearchRow[];
      nextCursor: string | null;
      /** No matches: filters to drop (seam, the count route's `without`). */
      without: readonly DropSuggestion[];
    };

export default function DiscoverScreen() {
  const { t, i18n } = useTranslation();
  const lang: 'en' | 'ar' = i18n.language === 'en' ? 'en' : 'ar';
  const theme = useTheme(lang);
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
  // Producer-only screen. A talent's bar has no Talent tab, but a deep link
  // (push notification, external URL, dev menu) could still land a talent
  // here. Bounce them home rather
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
  const [filters, setFilters] = useState<TalentFilterState>(EMPTY_TALENT_FILTERS);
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

  // The seams this server takes (probed once per session; the new rows stay
  // hidden until it answers, and for good on an older server's 404).
  const searchSupport = useSearchSupport();
  const caps = useMemo(() => talentCapsFor(searchSupport), [searchSupport]);
  const chips = useMemo(() => talentFilterChips(filters, caps), [filters, caps]);
  const serverQuery = useMemo(() => toTalentSearchQuery(filters, caps), [filters, caps]);

  /**
   * Seam: when nothing matches, the filters to drop (count route with
   * suggest). An older server's 404 turns the seams off; any other failure
   * just means no suggestions.
   */
  const dropSuggestions = useCallback(async (): Promise<readonly DropSuggestion[]> => {
    if (!caps.count || chips.length === 0) return [];
    try {
      const raw = await countTalent(toTalentSearchQuery(filters, caps, { forCount: true }), { suggest: true });
      return readTalentSearchCount(raw, chips)?.without ?? [];
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) noteCountRouteMissing();
      return [];
    }
  }, [caps, chips, filters]);

  // `quiet`: a restart the user didn't ask for (a stale page cursor) fails
  // silently like any page failure, without the search-failed toast.
  const refresh = useCallback(async (options: { quiet?: boolean } = {}) => {
    const seq = ++requestSeqRef.current;
    try {
      const result = await searchTalent({ ...serverQuery, q: nameQuery, limit: PAGE_SIZE });
      if (seq !== requestSeqRef.current) return;
      const without = result.items.length === 0 && !nameQuery ? await dropSuggestions() : [];
      if (seq !== requestSeqRef.current) return;
      setRefreshingResults(false);
      setLoad({
        status: 'ready',
        items: result.items,
        nextCursor: result.nextCursor,
        without,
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
  }, [serverQuery, dropSuggestions, nameQuery, t, toast]);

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
    // A cursor belongs to the search (and sort) that made it: while new
    // filters load, the old list's cursor is not asked for.
    if (refreshingResults) return;
    if (loadingMoreRef.current) return;
    loadingMoreRef.current = true;
    setLoadingMore(true);
    const cursor = load.nextCursor;
    // A newer search started after this page was asked for: drop the page.
    const seqAtStart = requestSeqRef.current;
    try {
      const result = await searchTalent({
        ...serverQuery,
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
          ...prev,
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
  }, [load, serverQuery, nameQuery, refresh, refreshingResults]);

  // New filters refetch (the effect below). Once results are on screen they
  // stay, faded, until the new ones land; a failure keeps them and says so
  // (the search-failed toast). Before the first results, the spinner.
  const applyFilters = useCallback((next: TalentFilterState) => {
    setFilters(next);
    setFilterSheetOpen(false);
    if (hasLoadedRef.current) setRefreshingResults(true);
    else setLoad({ status: 'loading' });
  }, []);

  // Re-run refresh when filters or the name search actually change.
  useEffect(() => {
    if (filters === EMPTY_TALENT_FILTERS && !nameQuery && !hasLoadedRef.current) return;
    void refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filters, nameQuery]);

  // The Apply label's live count (seam): exact matches, from the count
  // route. An older server's 404 turns the seams off.
  const countFor = useCallback(
    async (draft: TalentFilterState) => {
      try {
        const raw = await countTalent({ ...toTalentSearchQuery(draft, caps, { forCount: true }), q: nameQuery });
        return readTalentSearchCount(raw, [])?.exact ?? null;
      } catch (err) {
        if (err instanceof ApiError && err.status === 404) noteCountRouteMissing();
        return null;
      }
    },
    [caps, nameQuery],
  );

  // Chip words: the city, type and values in the reader's language.
  const skillSnapshot = useSkillTaxonomy();

  // Search box suggestions (src/lib/search-suggestions.ts): skills,
  // languages and dialects once the server filters by them, cities and
  // talent types today; matched on the phone in both languages.
  const suggestionSources = useMemo(() => {
    const en = i18n.getFixedT('en');
    const ar = i18n.getFixedT('ar');
    const skills = caps.skillsLanguages
      ? skillLanguageSources(
          pickableGroups(skillSnapshot.taxonomy, SKILL_AUDIENCES.ADULT),
          languageDialectGroups((d, l) => (l === 'en' ? en : ar)(`wizard.skills.dialects.${d}`), {
            languages: { en: en('discover.filters.languages'), ar: ar('discover.filters.languages') },
            dialects: { en: en('discover.filters.dialects'), ar: ar('discover.filters.dialects') },
          }),
        )
      : [];
    return [
      ...skills,
      ...citySources(),
      ...categorySources(offeredCategories('unknown', []), (c) => ({
        en: talentCategoryLabel(en, c),
        ar: talentCategoryLabel(ar, c),
      })),
    ];
  }, [i18n, caps.skillsLanguages, skillSnapshot.taxonomy]);
  const suggestions = useMemo(
    () => suggestFilters(searchText, suggestionSources, appliedSuggestionKeys(filters)),
    [searchText, suggestionSources, filters],
  );
  const chipLabel = useCallback(
    (chip: TalentFilterChip) =>
      talentChipLabel(chip, filters, {
        t,
        lang,
        skillLabel: (value) => displaySkill(skillSnapshot, value, lang),
        dayLabel: (day) => formatCalendarDay(day, lang),
      }),
    [filters, t, lang, skillSnapshot],
  );

  const renderTalentCard = useCallback(
    ({ item }: ListRenderItemInfo<TalentSearchRow>) => (
      <FadingResult opacity={resultsOpacity}>
      <TalentCard
        row={item}
        reel={searchRowReel(item)}
        filterCategory={filters.categories.length === 1 ? filters.categories[0] : undefined}
        width={cardWidth}
        singleColumn={columns === 1}
        onPress={() =>
          router.push(talentProfileHref(item.id) as never)
        }
      />
      </FadingResult>
    ),
    [router, filters.categories, cardWidth, columns, resultsOpacity],
  );

  const filterCount = chips.length;

  if (load.status === 'loading' || load.status === 'idle') {
    return (
      <ScreenShell>
        <TalentBar />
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
        <TalentBar />
        {/* A scroll view, so the card starts below the large title. */}
        <TabRootScroll>
        <ScrollView contentInsetAdjustmentBehavior="automatic">
          <EmptyState
            message={gate ? t('setup.gate.discoverBody') : t('discover.locked.body')}
            action={{
              label: gate ? t('setup.gate.cta') : t('discover.locked.cta'),
              onPress: () => router.push((gate ?? '/projects/new') as never),
            }}
            style={{ marginHorizontal: space[4], marginTop: space[2] }}
          />
        </ScrollView>
        </TabRootScroll>
      </ScreenShell>
    );
  }

  if (load.status === 'error') {
    return (
      <ScreenShell>
        <TalentBar />
        <TabRootScroll>
        <ScrollView contentInsetAdjustmentBehavior="automatic">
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
        </ScrollView>
        </TabRootScroll>
      </ScreenShell>
    );
  }

  // Exact matches, then the "Might also fit" rows (seam: a row's `missing`).
  const rows = splitMaybeRows(load.items);

  return (
    <ScreenShell underTabBar>
      <TalentBar
        filterCount={filterCount}
        onFilters={() => setFilterSheetOpen(true)}
        refreshing={refreshingResults}
      />
      {/* The keyboard rule (DESIGN.md, Keyboard): the list stays scrollable above the keyboard. */}
      <KeyboardAvoider>
      {/* The bar follows this list: the large title collapses as it scrolls. */}
      <TabRootScroll>
      <FlatList
        // The large title collapses into the bar as the list scrolls.
        contentInsetAdjustmentBehavior="automatic"
        // numColumns cannot change on a mounted list; the key remounts it
        // when the text size moves the grid between one and two columns.
        // Tradeoff: the remount drops the scroll position (back to the top)
        // and re-renders the loaded cards, but the data, cursor and filters
        // live in this screen's state and stay. It happens only when the
        // person crosses the accessibility text-size threshold, which is
        // rare, so that beats keeping two lists mounted or a manual grid.
        key={`talent-grid-${columns}`}
        data={rows.exact}
        keyExtractor={(item) => item.id}
        renderItem={renderTalentCard}
        keyboardShouldPersistTaps="handled"
        numColumns={columns}
        columnWrapperStyle={columns > 1 ? { gap: GRID_GAP } : undefined}
        contentContainerStyle={{
          paddingHorizontal: GRID_GUTTER,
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
        ListHeaderComponent={
          <Stack gap={3} style={{ marginBottom: space[4] }}>
            <SearchField
              value={searchText}
              onChangeText={setSearchText}
              placeholder={t('discover.search.placeholder')}
              clearLabel={t('discover.search.clear')}
            />
            {/* Filters the typed words could mean; a tap applies one as a
                chip, clears the text and keeps the keyboard up. People
                matching the name follow in the grid below. */}
            <FilterSuggestions
              suggestions={suggestions}
              lang={lang}
              onPick={(suggestion) => {
                applyFilters(withTalentSuggestion(filters, suggestion, caps.multiValue));
                setSearchText('');
              }}
            />
            {/* The design's talent types: All, Actor, Model (any modeling
                type) and Commercial. The same filter as the sheet's
                category; a category the segment does not name leaves no
                segment selected. */}
            <Segment<TalentTypeSegment>
              value={segmentOf(filters.categories)}
              onChange={(value) =>
                applyFilters({ ...filters, categories: value === ALL_TYPES ? [] : [value] })
              }
              options={TALENT_TYPE_SEGMENTS.map((value) => ({
                value,
                label:
                  value === ALL_TYPES ? t('discover.types.all') : t(`discover.types.${value}`),
              }))}
            />
            {/* The applied filters: each is a selected chip that removes
                itself when tapped, then "Clear filters" for all of them.
                The header's round Filters opens the sheet. */}
            {filterCount > 0 ? (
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
                        onPress={() => applyFilters(removeTalentFilterChip(filters, chip))}
                        accessibilityLabel={t('discover.filters.removeA11y', { label })}
                      />
                    );
                  })}
                  <Chip
                    label={t('discover.empty.clearFilters')}
                    onPress={() => applyFilters(clearTalentFilters(filters))}
                  />
                </ChipRow>
              </ScrollView>
            ) : null}
          </Stack>
        }
        ListEmptyComponent={
          // Only "maybe" people match: the list opens on Might also fit.
          rows.maybe.length > 0 ? undefined : nameQuery ? (
            <EmptyState
              message={t('discover.empty.noNameMatch')}
              action={{ label: t('discover.search.clear'), onPress: () => setSearchText('') }}
            />
          ) : filterCount > 0 ? (
            <NoMatches
              suggestions={load.without}
              chipLabel={chipLabel}
              onDrop={(dropped) => applyFilters(dropped.reduce(removeTalentFilterChip, filters))}
              onClear={() => applyFilters(clearTalentFilters(filters))}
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
          ) : rows.maybe.length > 0 ? (
            <AlsoFit
              items={rows.maybe}
              missingLine={(item) =>
                joinList(
                  rowMissing(item).map((m) => t(`discover.missing.${m}`)),
                  lang,
                )
              }
              renderCard={(item) => renderTalentCard({ item } as ListRenderItemInfo<TalentSearchRow>)}
            />
          ) : undefined
        }
      />
      </TabRootScroll>
      </KeyboardAvoider>
      <TalentSearchFilterSheet
        visible={filterSheetOpen}
        initial={filters}
        caps={caps}
        onApply={applyFilters}
        onCancel={() => setFilterSheetOpen(false)}
        countFor={caps.count ? countFor : undefined}
      />
    </ScreenShell>
  );
}

// =============================================================================

/** The design's type segment over Talent search. */
const ALL_TYPES = 'ALL' as const;
const TALENT_TYPE_SEGMENTS = [ALL_TYPES, 'ACTOR', ANY_MODELING_CATEGORY, 'COMMERCIAL_TALENT'] as const;
type TalentTypeSegment = (typeof TALENT_TYPE_SEGMENTS)[number];

function segmentOf(categories: readonly TalentCategory[]): TalentTypeSegment | null {
  if (categories.length === 0) return ALL_TYPES;
  if (categories.length > 1) return null;
  const [category] = categories;
  return (TALENT_TYPE_SEGMENTS as readonly string[]).includes(category) ? (category as TalentTypeSegment) : null;
}

// Row separator between grid rows.
function RowGap() {
  return <View style={{ height: space[5] }} />;
}

/**
 * No results with filters on: "No matches", then up to 3 filters to drop
 * when the server names them (seam: the count route's `without`, e.g.
 * "Without Fencing: 6 people"), then Clear filters.
 */
function NoMatches({
  suggestions,
  chipLabel,
  onDrop,
  onClear,
}: {
  suggestions: readonly DropSuggestion[];
  chipLabel: (chip: TalentFilterChip) => string;
  onDrop: (chips: readonly TalentFilterChip[]) => void;
  onClear: () => void;
}) {
  const { t, i18n } = useTranslation();
  const lang: 'en' | 'ar' = i18n.language === 'en' ? 'en' : 'ar';
  if (suggestions.length === 0) {
    return (
      <EmptyState
        message={t('discover.empty.noResults')}
        action={{ label: t('discover.empty.clearFilters'), onPress: onClear }}
      />
    );
  }
  return (
    <Stack gap={3}>
      <EmptyState message={t('discover.empty.noMatches')} />
      {suggestions.map((s) => (
        <Button
          key={s.chips.map((chip) => chip.key).join('|')}
          label={t('discover.empty.without', {
            filter: joinList(s.chips.map(chipLabel), lang),
            count: s.count,
          })}
          variant="secondary"
          size="md"
          fullWidth
          onPress={() => onDrop(s.chips)}
        />
      ))}
      <Button
        label={t('discover.empty.clearFilters')}
        variant="ghost"
        size="md"
        fullWidth
        onPress={onClear}
      />
    </Stack>
  );
}

/**
 * "Might also fit" (seam: includeMaybe): after the exact matches, the rows
 * the server marks with `missing`, each with one line saying what it misses.
 */
function AlsoFit({
  items,
  missingLine,
  renderCard,
}: {
  items: readonly TalentSearchRow[];
  missingLine: (item: TalentSearchRow) => string;
  renderCard: (item: TalentSearchRow) => React.ReactElement;
}) {
  const { t } = useTranslation();
  return (
    <Stack gap={3} style={{ marginTop: space[6] }}>
      <Text variant="title3" accessibilityRole="header">
        {t('discover.alsoFit.title')}
      </Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: GRID_GAP, rowGap: space[5] }}>
        {items.map((item) => {
          const missing = missingLine(item);
          return (
            <Stack key={item.id} gap={1}>
              {renderCard(item)}
              {missing ? (
                <Text variant="footnote" tone="secondary">
                  {t('discover.alsoFit.missing', { missing })}
                </Text>
              ) : null}
            </Stack>
          );
        })}
      </View>
    </Stack>
  );
}

// =============================================================================

/**
 * The tab's bar: the large title, then Saved talent and, once results can be
 * filtered, Filters as bar items. No bell: it lives on Projects only. Saved
 * shows in every state, since a producer can save from any profile they
 * open, not only from this grid.
 */
function TalentBar({
  filterCount = 0,
  onFilters,
  refreshing = false,
}: {
  filterCount?: number;
  onFilters?: () => void;
  /** New results are loading over the ones on screen. */
  refreshing?: boolean;
}) {
  const { t } = useTranslation();
  const router = useRouter();
  return (
    <NativeHeader
      title={t('discover.title', { defaultValue: 'Talent' })}
      items={[
        refreshing && {
          type: 'custom',
          key: 'refreshing',
          element: <RefreshingMark label={t('common.loading')} />,
        },
        // Opens a screen, not a toggle: no selected state.
        {
          type: 'button',
          label: t('talentSaved.list.title'),
          sf: 'bookmark',
          glyph: (color) => <BookmarkGlyph size={HEADER_GLYPH_SIZE} color={color} />,
          onPress: () => router.push('/saved-talent' as never),
        },
        onFilters && {
          type: 'button',
          label:
            filterCount > 0
              ? t('discover.filters.openCountA11y', { count: filterCount })
              : t('discover.filters.openA11y'),
          sf: 'line.3.horizontal.decrease.circle',
          glyph: (color) => <IconSymbol name="line.3.horizontal.decrease" size={HEADER_GLYPH_SIZE} color={color} />,
          badge: filterCount,
          onPress: onFilters,
        },
      ]}
    />
  );
}
