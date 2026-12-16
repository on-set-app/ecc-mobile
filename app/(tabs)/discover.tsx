import { useFocusEffect, useRouter } from 'expo-router';
import {
  type ReactElement,
  type ReactNode,
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { Image } from 'expo-image';
import {
  ActivityIndicator,
  FlatList,
  type ListRenderItemInfo,
  Pressable,
  RefreshControl,
  ScrollView,
  View,
} from 'react-native';

import {
  Avatar,
  Button,
  Chip,
  ScreenShell,
  SearchField,
  Stack,
  Text,
  useToast,
} from '@/src/design/components';
import { StateIllustration } from '@/src/design/illustrations/StateIllustration';
import { useTheme } from '@/src/design/theme';
import { radius, space } from '@/src/design/tokens';
import { useTabBarInset } from '@/src/design/use-tab-bar-inset';
import { ApiError } from '@/src/lib/api';
import { governorateLabel } from '@/src/lib/location-labels';
import { searchTalent } from '@/src/lib/talent-client';
import { talentNameQuery } from '@/src/lib/talent-name-query';
import { useDebouncedValue } from '@/src/lib/use-debounced-value';
import {
  TalentSearchFilterSheet,
  type TalentSearchFilters,
} from '@/src/screens/TalentSearchFilterSheet';
import type { TalentSearchRow } from '@/src/shared/dto/talent';
import { Roles } from '@/src/shared/enums';
import { useSession } from '@/src/store/session';
import { isolate } from '@/src/lib/bidi';
import { VerifiedCheck } from '@/src/screens/casting/CastingBits';

// =============================================================================
// Talent — producer-side talent browse (Talent Search Sprint, Phase 3; the
// route stays `discover`). ON-SET 2 (R-20): large title "Talent", one chip
// row (Filters + the applied filters), then a two-column headshot grid.
// -----------------------------------------------------------------------------
// Producer-only tab. Calls GET /v1/talents (PRODUCER-gated) which returns a
// cursor-paginated list of compact TalentSearchRow shapes sorted by
// lastActiveAt DESC. Locked state shown when the producer hasn't yet had
// their first project approved (canSearchTalent=false → 403 with code
// PRODUCER_NOT_APPROVED_FOR_SEARCH); CTA routes them to publish.
//
// Filters land in Phase 4. v1 ships unfiltered chronological-by-active list.
// 2026-11-09: a name search field above the filters (GET /v1/talents?q=).
// Typing keeps the current grid on screen until the new results land, and
// only the newest request may paint, so fast typing never flashes or
// shows an older query's results.
// =============================================================================

// Backend error code → mobile state. Named so a typo at the comparison
// site is impossible.
const ERR_NOT_APPROVED = 'PRODUCER_NOT_APPROVED_FOR_SEARCH';

const PAGE_SIZE = 20;
/** Wait this long after the last keystroke before searching. */
const SEARCH_DEBOUNCE_MS = 300;
// FlatList virtualization tuning — start paginating well before the user
// hits the bottom, and keep the mounted window small.
const END_REACHED_THRESHOLD = 0.4;
const INITIAL_NUM_TO_RENDER = 8;
const WINDOW_SIZE = 7;
/** Two headshots per row (R-20). */
const GRID_COLUMNS = 2;
/** Headshot frame, width : height (4:5 portrait). */
const HEADSHOT_RATIO = 4 / 5;

type Load =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'locked' }
  | { status: 'error'; message: string }
  | { status: 'ready'; items: TalentSearchRow[]; nextCursor: string | null };

export default function DiscoverScreen() {
  const { t, i18n } = useTranslation();
  const lang: 'en' | 'ar' = i18n.language === 'en' ? 'en' : 'ar';
  const theme = useTheme(lang);
  const tabBar = useTabBarInset();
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
  const [searchText, setSearchText] = useState('');
  const nameQuery = talentNameQuery(useDebouncedValue(searchText, SEARCH_DEBOUNCE_MS));
  const hasLoadedRef = useRef(false);
  // Only the newest search may paint (responses can land out of order).
  const requestSeqRef = useRef(0);
  // Synchronous in-flight guard for pagination — useState read in onScroll
  // is subject to stale closures, so we keep the lock in a ref.
  const loadingMoreRef = useRef(false);

  const refresh = useCallback(async () => {
    const seq = ++requestSeqRef.current;
    try {
      const result = await searchTalent({ ...filters, q: nameQuery, limit: PAGE_SIZE });
      if (seq !== requestSeqRef.current) return;
      setLoad({
        status: 'ready',
        items: result.items,
        nextCursor: result.nextCursor,
      });
      hasLoadedRef.current = true;
    } catch (err) {
      if (seq !== requestSeqRef.current) return;
      // Locked state — surface explanation, not error toast.
      if (err instanceof ApiError && err.code === ERR_NOT_APPROVED) {
        setLoad({ status: 'locked' });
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
    } catch {
      // Silent — user can pull-to-refresh to recover.
    } finally {
      loadingMoreRef.current = false;
      setLoadingMore(false);
    }
  }, [load, filters, nameQuery]);

  // When the user applies new filters, reset hasLoadedRef + load and
  // refetch. Don't keep the previous list — filter changes invalidate it.
  const applyFilters = useCallback((next: TalentSearchFilters) => {
    setFilters(next);
    setFilterSheetOpen(false);
    hasLoadedRef.current = false;
    setLoad({ status: 'loading' });
  }, []);

  // Re-run refresh when filters or the name search actually change.
  useEffect(() => {
    if (Object.keys(filters).length === 0 && !nameQuery && !hasLoadedRef.current) return;
    void refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filters, nameQuery]);

  const renderTalentCard = useCallback(
    ({ item }: ListRenderItemInfo<TalentSearchRow>) => (
      <TalentCard
        row={item}
        lang={lang}
        onPress={() =>
          router.push({
            pathname: '/profiles/talent/[id]',
            params: { id: item.id },
          } as never)
        }
      />
    ),
    [lang, router],
  );

  const filterCount = activeFilterCount(filters);

  if (load.status === 'loading' || load.status === 'idle') {
    return (
      <ScreenShell>
        <LargeTitle />
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator color={theme.text.secondary} />
        </View>
      </ScreenShell>
    );
  }

  if (load.status === 'locked') {
    return (
      <ScreenShell>
        <LargeTitle />
        <CenteredMessage
          title={t('discover.locked.title', {
            defaultValue: 'Talent search opens after your first project',
          })}
          body={t('discover.locked.body', {
            defaultValue:
              'Publish a casting call and our team approves it. Once your first project is live, you can browse talent directly.',
          })}
        >
          <Button
            label={t('discover.locked.cta', { defaultValue: 'Create a project' })}
            variant="primary"
            size="md"
            onPress={() => router.push('/projects/new' as never)}
          />
        </CenteredMessage>
      </ScreenShell>
    );
  }

  if (load.status === 'error') {
    return (
      <ScreenShell>
        <LargeTitle />
        <CenteredMessage
          title={t('discover.errors.load', { defaultValue: 'Could not load talents.' })}
          body={load.message}
        >
          <Button
            label={t('discover.errors.retry', { defaultValue: 'Try again' })}
            variant="secondary"
            size="md"
            onPress={() => {
              setLoad({ status: 'loading' });
              void refresh();
            }}
          />
        </CenteredMessage>
      </ScreenShell>
    );
  }

  return (
    <ScreenShell underTabBar>
      <FlatList
        data={load.items}
        keyExtractor={(item) => item.id}
        renderItem={renderTalentCard}
        numColumns={GRID_COLUMNS}
        columnWrapperStyle={{ gap: space[3] }}
        scrollIndicatorInsets={tabBar.scrollIndicatorInsets}
        contentContainerStyle={{
          paddingHorizontal: space[4],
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
            <LargeTitle inset={false} />
            <SearchField
              value={searchText}
              onChangeText={setSearchText}
              placeholder={t('discover.search.placeholder')}
              clearLabel={t('discover.search.clear')}
            />
            {/* One control row: Filters opens the sheet; each applied filter
                is a selected chip that removes itself when tapped. */}
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={{ marginHorizontal: -space[4] }}
              contentContainerStyle={{ paddingHorizontal: space[4], gap: space[2] }}
            >
              <Chip
                label={
                  filterCount > 0
                    ? `${t('discover.filters.title', { defaultValue: 'Filters' })} · ${filterCount}`
                    : t('discover.filters.title', { defaultValue: 'Filters' })
                }
                onPress={() => setFilterSheetOpen(true)}
                accessibilityLabel={t('discover.filters.openA11y', {
                  defaultValue: 'Open filters',
                })}
              />
              <FilterChips filters={filters} onChange={applyFilters} t={t} />
            </ScrollView>
            {load.items.length > 0 ? (
              <Text variant="footnote" tone="secondary">
                {t('discover.orderNote', { defaultValue: 'Recently active first' })}
              </Text>
            ) : null}
          </Stack>
        }
        ListEmptyComponent={
          nameQuery ? (
            <CenteredMessage illustrated
              title={t('discover.empty.noNameMatch')}
              body={t('discover.empty.noNameMatchHint')}
            >
              <Button
                label={t('discover.search.clear')}
                variant="secondary"
                size="sm"
                onPress={() => setSearchText('')}
              />
            </CenteredMessage>
          ) : (
          <CenteredMessage illustrated
            title={
              filterCount > 0
                ? t('discover.empty.noResults', {
                    defaultValue: 'No talents match these filters.',
                  })
                : t('discover.empty.noTalents', {
                    defaultValue: 'No talent profiles yet.',
                  })
            }
            body={
              filterCount > 0
                ? t('discover.empty.hint', {
                    defaultValue: 'Try removing one to widen the pool.',
                  })
                : t('discover.empty.checkBack', {
                    defaultValue: 'Check back as new talents join ON-SET.',
                  })
            }
          >
            {filterCount > 0 ? (
              <Button
                label={t('discover.empty.clearFilters', { defaultValue: 'Clear filters' })}
                variant="secondary"
                size="sm"
                onPress={() => applyFilters({})}
              />
            ) : null}
          </CenteredMessage>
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
        t(`projects.role.categoryOptions.${filters.category}`, {
          defaultValue: filters.category,
        }),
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

/** Tab-root large title. No bell: it lives on Projects only. */
function LargeTitle({ inset = true }: { inset?: boolean }) {
  const { t } = useTranslation();
  return (
    <Text
      variant="largeTitle"
      accessibilityRole="header"
      style={{
        paddingHorizontal: inset ? space[4] : 0,
        paddingTop: space[2],
      }}
    >
      {t('discover.title', { defaultValue: 'Talent' })}
    </Text>
  );
}

/** Empty, locked and error states: plain text on the canvas, no box. */
function CenteredMessage({
  title,
  body,
  children,
  illustrated = false,
}: {
  title: string;
  body: string;
  children?: ReactNode;
  illustrated?: boolean;
}) {
  return (
    <View
      style={{
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: space[6],
        paddingVertical: space[10],
      }}
    >
      <Stack gap={4} style={{ alignItems: 'center' }}>
        {illustrated ? <StateIllustration kind="next-scene" /> : null}
        <Stack gap={1} style={{ alignItems: 'center' }}>
          <Text variant="headline" align="center">
            {title}
          </Text>
          <Text variant="subhead" tone="secondary" align="center">
            {body}
          </Text>
        </Stack>
        {children}
      </Stack>
    </View>
  );
}

// =============================================================================
// TalentCard — headshot first (4:5), name with the verified check, one meta
// line, then activity. Faces lead; no box around the card.
// =============================================================================

function TalentCard({
  row,
  lang,
  onPress,
}: {
  row: TalentSearchRow;
  lang: 'en' | 'ar';
  onPress: () => void;
}) {
  const { t } = useTranslation();
  const theme = useTheme(lang);
  const meta = [
    row.ageBucket,
    // The place in the UI language only (stored cities are often Arabic).
    isolate(governorateLabel(row.governorate, lang)),
    row.heightCm !== null ? t('profile.heightCm', { value: row.heightCm }) : null,
  ]
    .filter(Boolean)
    .join(' · ');

  const activity = [
    t(`discover.lastActive.${row.lastActiveBucket}`, {
      defaultValue: row.lastActiveBucket,
    }),
    // Reputation, as a sentence — hidden until the first rating lands
    // (avg is null at count 0).
    row.ratingCount > 0 && row.ratingAvg !== null
      ? t('discover.ratedBy', {
          defaultValue: 'rated {{value}} by {{count}}',
          value: row.ratingAvg.toFixed(1),
          count: row.ratingCount,
        })
      : null,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={t('profile.openTalentProfile', {
        defaultValue: 'View {{name}}',
        name: isolate(row.displayName),
      })}
      style={({ pressed }) => ({ flex: 1 / GRID_COLUMNS, gap: space[2], opacity: pressed ? 0.85 : 1 })}
    >
      <View
        style={{
          aspectRatio: HEADSHOT_RATIO,
          borderRadius: radius.md,
          overflow: 'hidden',
          backgroundColor: theme.chip,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {row.primaryPhotoUrl ? (
          <Image
            source={{ uri: row.primaryPhotoUrl }}
            style={{ width: '100%', height: '100%' }}
            contentFit="cover"
            transition={150}
            accessibilityLabel={t('discover.headshotA11y', {
              defaultValue: 'Headshot of {{name}}',
              name: row.displayName,
            })}
          />
        ) : (
          <Avatar name={row.displayName} size={72} />
        )}
      </View>
      <View style={{ gap: 2 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[1] }}>
          <Text variant="headline" numberOfLines={1} style={{ flexShrink: 1 }}>
            {row.displayName}
          </Text>
          {row.verified ? <VerifiedCheck size={15} /> : null}
        </View>
        {meta ? (
          <Text variant="footnote" tone="secondary" numberOfLines={1}>
            {meta}
          </Text>
        ) : null}
        <Text variant="footnote" tone="tertiary" numberOfLines={1}>
          {activity}
        </Text>
      </View>
    </Pressable>
  );
}
