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
import {
  ActivityIndicator,
  FlatList,
  type ListRenderItemInfo,
  Pressable,
  RefreshControl,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  Avatar,
  Button,
  DrillInIcon,
  NotificationBell,
  Stack,
  Surface,
  Tag,
  Text,
} from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { space } from '@/src/design/tokens';
import { ApiError } from '@/src/lib/api';
import { searchTalent } from '@/src/lib/talent-client';
import {
  TalentSearchFilterSheet,
  type TalentSearchFilters,
} from '@/src/screens/TalentSearchFilterSheet';
import type { TalentSearchRow } from '@/src/shared/dto/talent';
import { Roles } from '@/src/shared/enums';
import { useSession } from '@/src/store/session';

// =============================================================================
// Discover — producer-side talent browse (Talent Search Sprint, Phase 3).
// -----------------------------------------------------------------------------
// Producer-only tab. Calls GET /v1/talents (PRODUCER-gated) which returns a
// cursor-paginated list of compact TalentSearchRow shapes sorted by
// lastActiveAt DESC. Locked state shown when the producer hasn't yet had
// their first project approved (canSearchTalent=false → 403 with code
// PRODUCER_NOT_APPROVED_FOR_SEARCH); CTA routes them to publish.
//
// Filters land in Phase 4. v1 ships unfiltered chronological-by-active list.
// =============================================================================

// Backend error code → mobile state. Named so a typo at the comparison
// site is impossible.
const ERR_NOT_APPROVED = 'PRODUCER_NOT_APPROVED_FOR_SEARCH';

const PAGE_SIZE = 20;
// FlatList virtualization tuning — start paginating well before the user
// hits the bottom, and keep the mounted window small.
const END_REACHED_THRESHOLD = 0.4;
const INITIAL_NUM_TO_RENDER = 8;
const WINDOW_SIZE = 7;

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
  const router = useRouter();
  const session = useSession();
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
  const hasLoadedRef = useRef(false);
  // Synchronous in-flight guard for pagination — useState read in onScroll
  // is subject to stale closures, so we keep the lock in a ref.
  const loadingMoreRef = useRef(false);

  const refresh = useCallback(async () => {
    try {
      const result = await searchTalent({ ...filters, limit: PAGE_SIZE });
      setLoad({
        status: 'ready',
        items: result.items,
        nextCursor: result.nextCursor,
      });
      hasLoadedRef.current = true;
    } catch (err) {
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
      }
    }
  }, [filters, t]);

  useFocusEffect(
    useCallback(() => {
      // Drive the loading state from hasLoadedRef rather than load.status
      // so re-renders triggered by setLoad don't re-fire this effect and
      // double-fetch — `load.status` was previously in the dep array and
      // changed inside the effect body, creating a re-fire loop on retry.
      if (!hasLoadedRef.current) setLoad({ status: 'loading' });
      void refresh();
    }, [refresh]),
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
      const result = await searchTalent({
        ...filters,
        cursor,
        limit: PAGE_SIZE,
      });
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
  }, [load, filters]);

  // When the user applies new filters, reset hasLoadedRef + load and
  // refetch. Don't keep the previous list — filter changes invalidate it.
  const applyFilters = useCallback((next: TalentSearchFilters) => {
    setFilters(next);
    setFilterSheetOpen(false);
    hasLoadedRef.current = false;
    setLoad({ status: 'loading' });
  }, []);

  // Re-run refresh when filters actually change.
  useEffect(() => {
    if (Object.keys(filters).length === 0 && !hasLoadedRef.current) return;
    void refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filters]);

  const renderTalentRow = useCallback(
    ({ item }: ListRenderItemInfo<TalentSearchRow>) => (
      <TalentRowCard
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

  if (load.status === 'loading' || load.status === 'idle') {
    return (
      <ScreenShell>
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator color={theme.accent} />
        </View>
      </ScreenShell>
    );
  }

  if (load.status === 'locked') {
    return (
      <ScreenShell>
        <Header />
        <View
          style={{
            flex: 1,
            alignItems: 'center',
            justifyContent: 'center',
            paddingHorizontal: space[5],
          }}
        >
          <Surface padding={5} radiusKey="lg" variant="solid">
            <Stack gap={3} style={{ alignItems: 'center' }}>
              <Text variant="h3" tone="primary" align="center">
                {t('discover.locked.title', {
                  defaultValue: 'Talent search opens after your first project',
                })}
              </Text>
              <Text variant="body" tone="secondary" align="center">
                {t('discover.locked.body', {
                  defaultValue:
                    'Publish a casting call and our team approves it. Once your first project is live, you can browse talent directly.',
                })}
              </Text>
              <Button
                label={t('discover.locked.cta', {
                  defaultValue: 'Create a project',
                })}
                variant="primary"
                size="md"
                onPress={() => router.push('/projects/new' as never)}
              />
            </Stack>
          </Surface>
        </View>
      </ScreenShell>
    );
  }

  if (load.status === 'error') {
    return (
      <ScreenShell>
        <Header />
        <View
          style={{
            flex: 1,
            alignItems: 'center',
            justifyContent: 'center',
            paddingHorizontal: space[5],
          }}
        >
          <Stack gap={4} style={{ alignItems: 'center' }}>
            <Text variant="h3" tone="primary" align="center">
              {t('discover.errors.load', {
                defaultValue: 'Could not load talents.',
              })}
            </Text>
            <Text variant="body" tone="secondary" align="center">
              {load.message}
            </Text>
            <Button
              label={t('discover.errors.retry', { defaultValue: 'Try again' })}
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

  return (
    <ScreenShell>
      <FlatList
        data={load.items}
        keyExtractor={(item) => item.id}
        renderItem={renderTalentRow}
        contentContainerStyle={{
          paddingHorizontal: space[5],
          paddingTop: space[3],
          paddingBottom: space[16],
        }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={theme.accent}
          />
        }
        onEndReached={() => void loadMore()}
        onEndReachedThreshold={END_REACHED_THRESHOLD}
        initialNumToRender={INITIAL_NUM_TO_RENDER}
        windowSize={WINDOW_SIZE}
        ItemSeparatorComponent={RowGap}
        ListHeaderComponent={
          <Stack gap={5} style={{ marginBottom: space[5] }}>
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'flex-start',
                justifyContent: 'space-between',
                gap: space[3],
              }}
            >
              <Stack gap={2} style={{ flex: 1 }}>
                <Text variant="display" tone="primary">
                  {t('discover.title', { defaultValue: 'Discover' })}
                </Text>
                <Text variant="body" tone="secondary">
                  {t('discover.subtitle', {
                    defaultValue: 'Browse talents on ECC.',
                  })}
                </Text>
              </Stack>
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: space[3],
                  paddingTop: space[2],
                }}
              >
                <Pressable
                  onPress={() => setFilterSheetOpen(true)}
                  hitSlop={12}
                  accessibilityRole="button"
                  accessibilityLabel={t('discover.filters.openA11y', {
                    defaultValue: 'Open filters',
                  })}
                >
                  <Text variant="caption" tone="accent" weight="600">
                    {t('discover.filters.cta', { defaultValue: 'Filter' })}
                    {activeFilterCount(filters) > 0
                      ? ` · ${activeFilterCount(filters)}`
                      : ''}
                  </Text>
                </Pressable>
                <NotificationBell />
              </View>
            </View>

            {/* Applied filters chip row — each chip removes its own filter
                when tapped; lets the producer adjust without re-opening
                the sheet. */}
            {activeFilterCount(filters) > 0 ? (
              <View
                style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2] }}
              >
                {renderFilterChips(filters, (next) => applyFilters(next), t)}
              </View>
            ) : null}
          </Stack>
        }
        ListEmptyComponent={
          <Surface padding={5} radiusKey="lg" variant="solid">
            <Stack gap={3} style={{ alignItems: 'center' }}>
              <Text variant="h3" tone="primary" align="center">
                {activeFilterCount(filters) > 0
                  ? t('discover.empty.noResults', {
                      defaultValue: 'No talents match these filters.',
                    })
                  : t('discover.empty.noTalents', {
                      defaultValue: 'No talent profiles yet.',
                    })}
              </Text>
              <Text variant="body" tone="secondary" align="center">
                {activeFilterCount(filters) > 0
                  ? t('discover.empty.hint', {
                      defaultValue: 'Try removing one to widen the pool.',
                    })
                  : t('discover.empty.checkBack', {
                      defaultValue: 'Check back as new talents join ECC.',
                    })}
              </Text>
              {activeFilterCount(filters) > 0 ? (
                <Button
                  label={t('discover.empty.clearFilters', {
                    defaultValue: 'Clear filters',
                  })}
                  variant="ghost"
                  size="sm"
                  onPress={() => applyFilters({})}
                />
              ) : null}
            </Stack>
          </Surface>
        }
        ListFooterComponent={
          loadingMore ? (
            <View style={{ paddingVertical: space[4], marginTop: space[3] }}>
              <ActivityIndicator color={theme.accent} />
            </View>
          ) : null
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

// ON-SET flat tab-screen chrome — plain theme.bg canvas + safe area.
// Replaces the glass-era GlassBackdrop gradient wash.
function ScreenShell({ children }: { children?: ReactNode }) {
  const theme = useTheme();
  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <SafeAreaView style={{ flex: 1 }}>{children}</SafeAreaView>
    </View>
  );
}

// Row separator — reproduces the Stack gap={3} spacing the pre-FlatList
// layout used between cards.
function RowGap() {
  return <View style={{ height: space[3] }} />;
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

function renderFilterChips(
  filters: TalentSearchFilters,
  onChange: (next: TalentSearchFilters) => void,
  t: TFunction,
): ReactElement[] {
  const chips: ReactElement[] = [];
  const tag = (key: string, label: string, removeKey: keyof TalentSearchFilters) => (
    <Pressable
      key={key}
      onPress={() => {
        const next = { ...filters };
        delete next[removeKey];
        onChange(next);
      }}
      hitSlop={6}
      accessibilityRole="button"
      accessibilityLabel={t('discover.filters.removeA11y', {
        defaultValue: 'Remove filter {{label}}',
        label,
      })}
    >
      <Tag label={`${label} ×`} tone="accent" size="sm" />
    </Pressable>
  );
  if (filters.category)
    chips.push(
      tag(
        'cat',
        t(`projects.role.categoryOptions.${filters.category}`, {
          defaultValue: filters.category,
        }),
        'category',
      ),
    );
  if (filters.gender)
    chips.push(
      tag(
        'g',
        t(`projects.role.genderOptions.${filters.gender}`, {
          defaultValue: filters.gender,
        }),
        'gender',
      ),
    );
  if (filters.governorate) chips.push(tag('gov', filters.governorate, 'governorate'));
  if (filters.ageMin !== undefined)
    chips.push(tag('amin', `${filters.ageMin}+`, 'ageMin'));
  if (filters.ageMax !== undefined)
    chips.push(tag('amax', `≤${filters.ageMax}`, 'ageMax'));
  if (filters.openToTravel)
    chips.push(
      tag(
        'tr',
        t('discover.filters.openToTravel', { defaultValue: 'Open to travel' }),
        'openToTravel',
      ),
    );
  return chips;
}

// =============================================================================

function Header() {
  const { t } = useTranslation();
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'flex-start',
        justifyContent: 'space-between',
        paddingHorizontal: space[5],
        paddingTop: space[3],
        paddingBottom: space[2],
        gap: space[3],
      }}
    >
      <Text variant="display" tone="primary">
        {t('discover.title', { defaultValue: 'Discover' })}
      </Text>
      <View style={{ paddingTop: space[2] }}>
        <NotificationBell />
      </View>
    </View>
  );
}

// =============================================================================

// The ★ glyph (not the icon component) keeps this a single cheap text node
// in a virtualized list row. One decimal matches the profile display.
function formatRatingSummary(avg: number, count: number): string {
  return `★ ${avg.toFixed(1)} (${count})`;
}

function TalentRowCard({
  row,
  lang: _lang,
  onPress,
}: {
  row: TalentSearchRow;
  lang: 'en' | 'ar';
  onPress: () => void;
}) {
  const { t } = useTranslation();
  const meta = [
    row.categories
      .map((c) => t(`projects.role.categoryOptions.${c}`, { defaultValue: c }))
      .slice(0, 2)
      .join(' · '),
    row.ageBucket,
    row.city ?? row.governorate,
    row.heightCm !== null
      ? t('profile.heightCm', { value: row.heightCm })
      : null,
  ]
    .filter(Boolean)
    .join(' · ');

  const lastActive = t(`discover.lastActive.${row.lastActiveBucket}`, {
    defaultValue: row.lastActiveBucket,
  });

  return (
    <Pressable
      onPress={onPress}
      hitSlop={4}
      accessibilityRole="button"
      accessibilityLabel={t('profile.openTalentProfile', {
        defaultValue: 'View {{name}}',
        name: row.displayName,
      })}
    >
      <Surface padding={4} radiusKey="lg" variant="solid">
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[3] }}>
          <Avatar name={row.displayName} photoUrl={row.primaryPhotoUrl} size={56} />
          <View style={{ flex: 1, gap: 2 }}>
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: space[2],
                flexWrap: 'wrap',
              }}
            >
              <Text variant="h3" tone="primary" weight="600" numberOfLines={1}>
                {row.displayName}
              </Text>
              {row.verified ? (
                <Tag
                  label={t('explore.verified', { defaultValue: 'Verified' })}
                  tone="success"
                  size="sm"
                />
              ) : null}
            </View>
            {/* Compact reputation line — hidden until the first rating
                lands (avg is null at count 0). */}
            {row.ratingCount > 0 && row.ratingAvg !== null ? (
              <Text
                variant="caption"
                tone="accent"
                weight="600"
                numberOfLines={1}
                accessibilityLabel={t('rating.starsWithCountA11y', {
                  value: row.ratingAvg.toFixed(1),
                  count: row.ratingCount,
                })}
              >
                {formatRatingSummary(row.ratingAvg, row.ratingCount)}
              </Text>
            ) : null}
            <Text variant="caption" tone="secondary" numberOfLines={1}>
              {meta}
            </Text>
            <Text variant="caption" tone="tertiary" numberOfLines={1}>
              {lastActive}
            </Text>
          </View>
          <DrillInIcon direction="forward" size={24} />
        </View>
      </Surface>
    </Pressable>
  );
}
