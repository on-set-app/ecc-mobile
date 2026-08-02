import { useFocusEffect, useRouter } from 'expo-router';
import { type ReactNode, useCallback, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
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
import { rangeSeparator } from '@/src/i18n/glyphs';
import { ApiError } from '@/src/lib/api';
import { listOpenRoles } from '@/src/lib/discovery-client';
import type { DiscoverRoleView } from '@/src/shared/dto/discovery';

// =============================================================================
// Talent discovery feed (Sprint 5).
// -----------------------------------------------------------------------------
// Replaces the "Discovery, soon" placeholder. Renders the talent's open-role
// feed (PUBLISHED projects, role.closedAt = null), newest first. Pull-to-
// refresh + tap-to-detail. The detail screen at /roles/[id] takes the
// projectId via route param so the talent can apply without producer-only
// access to the full project endpoint.
// =============================================================================

// Cursor pagination — first page seeds the feed, onEndReached appends.
const PAGE_SIZE = 20;
// FlatList virtualization tuning — start paginating well before the user
// hits the bottom, and keep the mounted window small.
const END_REACHED_THRESHOLD = 0.4;
const INITIAL_NUM_TO_RENDER = 8;
const WINDOW_SIZE = 7;

type Load =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; items: DiscoverRoleView[]; nextCursor: string | null };

export default function ExploreScreen() {
  const { t, i18n } = useTranslation();
  const lang: 'en' | 'ar' = i18n.language === 'en' ? 'en' : 'ar';
  const theme = useTheme(lang);
  const router = useRouter();
  const [load, setLoad] = useState<Load>({ status: 'idle' });
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const hasLoadedRef = useRef(false);
  // Synchronous in-flight guard for pagination — useState read in
  // onEndReached is subject to stale closures, so the lock lives in a ref.
  const loadingMoreRef = useRef(false);

  const refresh = useCallback(async () => {
    try {
      const result = await listOpenRoles({ limit: PAGE_SIZE });
      setLoad({
        status: 'ready',
        items: result.items,
        nextCursor: result.nextCursor,
      });
      hasLoadedRef.current = true;
    } catch (err) {
      // First-load error → show error state. Subsequent errors during
      // pull-to-refresh keep the existing data and silently fail (the
      // ActivityIndicator hides; the user can pull again).
      if (!hasLoadedRef.current) {
        const message = err instanceof ApiError ? err.message : t('explore.errorLoad');
        setLoad({ status: 'error', message });
      }
    }
  }, [t]);

  useFocusEffect(
    useCallback(() => {
      if (load.status === 'idle') setLoad({ status: 'loading' });
      void refresh();
    }, [load.status, refresh]),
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
      const result = await listOpenRoles({ cursor, limit: PAGE_SIZE });
      setLoad((prev) => {
        // Drop the page if a refresh replaced the list while in flight.
        if (prev.status !== 'ready' || prev.nextCursor !== cursor) return prev;
        // Append + dedupe by id — a refresh racing a page fetch (or a role
        // shifting pages as new ones publish) must not double-render.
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
  }, [load]);

  const renderRoleRow = useCallback(
    ({ item }: ListRenderItemInfo<DiscoverRoleView>) => (
      <DiscoverRoleCard
        role={item}
        lang={lang}
        onPress={() =>
          router.push({
            pathname: '/roles/[id]',
            params: { id: item.id, projectId: item.project.id },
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
            <Text variant="h3" tone="primary" align="center">
              {t('explore.errorLoad')}
            </Text>
            <Text variant="body" tone="secondary" align="center">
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

  return (
    <ScreenShell>
      <FlatList
        data={load.items}
        keyExtractor={(item) => item.id}
        renderItem={renderRoleRow}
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
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'flex-start',
              justifyContent: 'space-between',
              gap: space[3],
              marginBottom: space[5],
            }}
          >
            <Stack gap={2} style={{ flex: 1 }}>
              <Text variant="display" tone="primary">
                {t('explore.title')}
              </Text>
              <Text variant="body" tone="secondary">
                {t('explore.subtitle')}
              </Text>
            </Stack>
            <View style={{ paddingTop: space[2] }}>
              <NotificationBell />
            </View>
          </View>
        }
        ListEmptyComponent={
          <Surface padding={5} radiusKey="lg" variant="solid">
            <Stack gap={3} style={{ alignItems: 'center' }}>
              <Text variant="h3" tone="primary" align="center">
                {t('explore.empty')}
              </Text>
              <Text variant="body" tone="secondary" align="center">
                {t('explore.emptyHint', {
                  defaultValue:
                    'New casting calls land here as producers publish them.',
                })}
              </Text>
              <Button
                label={t('explore.emptyRefresh', { defaultValue: 'Refresh' })}
                variant="primary"
                size="md"
                onPress={() => {
                  // Reset the first-load flag so a failed refetch surfaces
                  // the error state (with its retry) instead of a spinner
                  // that never resolves.
                  hasLoadedRef.current = false;
                  setLoad({ status: 'loading' });
                  void refresh();
                }}
              />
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
    </ScreenShell>
  );
}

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

// =============================================================================
// DiscoverRoleCard — single feed row.
// Visually mirrors the Sprint 3 ProjectStatusBadge / role-row pattern: gold
// pay pill on PAID roles, neutral pill otherwise; meta row with category /
// gender / age range / location separated by '·'; small project-context
// caption above the role title so the talent reads "FILM in CAIRO" before
// the role's own headline.
// =============================================================================
function DiscoverRoleCard({
  role,
  lang,
  onPress,
}: {
  role: DiscoverRoleView;
  lang: 'en' | 'ar';
  onPress: () => void;
}) {
  const { t } = useTranslation();
  const theme = useTheme(lang);
  const router = useRouter();
  const ageRange =
    role.ageMin !== null && role.ageMax !== null
      ? `${role.ageMin}–${role.ageMax}`
      : null;
  const meta = [
    t(`projects.role.categoryOptions.${role.category}`, {
      defaultValue: role.category,
    }),
    role.gender
      ? t(`projects.role.genderOptions.${role.gender}`, {
          defaultValue: role.gender,
        })
      : null,
    ageRange,
  ]
    .filter(Boolean)
    .join(' · ');
  const projectCaption = [
    t(`projects.types.${role.project.type}`, { defaultValue: role.project.type }),
    `${role.project.city}, ${role.project.governorate}`,
  ].join(' · ');

  const producer = role.project.producer;

  return (
    <Pressable onPress={onPress} hitSlop={4}>
      <Surface padding={4} radiusKey="lg" variant="solid">
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[3] }}>
          <View style={{ flex: 1, gap: 4 }}>
            <Text
              variant="caption"
              tone="tertiary"
              weight="600"
              style={{ letterSpacing: 0.6 }}
              numberOfLines={1}
            >
              {projectCaption.toUpperCase()}
            </Text>
            {/* Producer + verified-trust signal — the entire row is
                tappable to drill into the producer's public profile
                (Productions panel). The chevron is the affordance. */}
            <Pressable
              onPress={(e) => {
                // RN's responder system grants control to the deepest
                // Pressable, so the outer card's role-detail nav doesn't
                // also fire. stopPropagation kept for parity with web.
                e.stopPropagation?.();
                router.push({
                  pathname: '/profiles/producer/[id]',
                  params: { id: producer.id },
                } as never);
              }}
              hitSlop={6}
              accessibilityRole="button"
              accessibilityLabel={t('profile.openProducerProfile', {
                defaultValue: 'View {{company}}',
                company: producer.companyName,
              })}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: space[2],
                marginTop: 2,
                marginBottom: 2,
              }}
            >
              {/* Producer logo placeholder — initials disc until logo
                  upload lands. Backstage / Casting Networks both surface
                  the company logo on listings; the brass-initials disc
                  makes the producer feel real even pre-upload. */}
              <Avatar name={producer.companyName} size={28} />
              <Text
                variant="caption"
                tone="secondary"
                weight="600"
                numberOfLines={1}
                style={{ flexShrink: 1 }}
              >
                {producer.companyName}
              </Text>
              {producer.verified ? (
                <Tag label={t('explore.verified', { defaultValue: 'Verified' })} tone="success" />
              ) : null}
              <DrillInIcon direction="forward" size={12} tone="accent" />
            </Pressable>
            <Text variant="h3" tone="primary" weight="600" numberOfLines={1}>
              {role.title}
            </Text>
            <Text variant="caption" tone="secondary" numberOfLines={1}>
              {meta}
            </Text>
            {/* Pay + project shoot-window row */}
            <View
              style={{
                flexDirection: 'row',
                flexWrap: 'wrap',
                gap: space[2],
                marginTop: 4,
                alignItems: 'center',
              }}
            >
              {role.payStatus === 'PAID' ? (
                <Tag
                  label={
                    role.payAmountEgp !== null
                      ? new Intl.NumberFormat('en-EG', {
                          style: 'currency',
                          currency: 'EGP',
                          maximumFractionDigits: 0,
                        }).format(role.payAmountEgp)
                      : 'PAID'
                  }
                  tone="accent"
                />
              ) : (
                <Tag
                  label={t(`projects.role.payStatus.${role.payStatus}`, {
                    defaultValue: role.payStatus,
                  })}
                />
              )}
              {role.project.shootStart || role.project.shootEnd ? (
                <Tag
                  label={formatShootWindow(
                    role.project.shootStart,
                    role.project.shootEnd,
                    lang,
                  )}
                />
              ) : null}
            </View>
          </View>
          <DrillInIcon direction="forward" size={24} />
        </View>
      </Surface>
    </Pressable>
  );
}

// PayPill / NeutralPill removed — replaced by the universal `<Tag>` design
// primitive (src/design/components/Tag.tsx), which solves the Cairo-line-
// height-vs-pill-centering issue once for the whole app.

function formatShootWindow(
  start: string | null,
  end: string | null,
  lang: 'en' | 'ar',
): string {
  const arrow = rangeSeparator(lang);
  const fmt = (iso: string) => {
    const ymd = iso.slice(0, 10);
    const [y, m, d] = ymd.split('-').map(Number);
    if (!y || !m || !d) return ymd;
    const date = new Date(Date.UTC(y, m - 1, d));
    return date.toLocaleDateString(lang === 'ar' ? 'ar-EG' : 'en-GB', {
      day: 'numeric',
      month: 'short',
      timeZone: 'UTC',
    });
  };
  if (start && end) return `${fmt(start)} ${arrow} ${fmt(end)}`;
  if (start) return `${fmt(start)} ${arrow}`;
  if (end) return `${arrow} ${fmt(end)}`;
  return '';
}
