import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';

import {
  Avatar,
  Button,
  DrillInIcon,
  GlassBackdrop,
  NotificationBell,
  Stack,
  Surface,
  Tag,
  Text,
} from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { space } from '@/src/design/tokens';
import { forwardChevron, rangeSeparator } from '@/src/i18n/glyphs';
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
  const hasLoadedRef = useRef(false);

  const refresh = useCallback(async () => {
    try {
      const result = await listOpenRoles({ limit: 20 });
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

  if (load.status === 'loading' || load.status === 'idle') {
    return (
      <GlassBackdrop>
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator color={theme.accent} />
        </View>
      </GlassBackdrop>
    );
  }

  if (load.status === 'error') {
    return (
      <GlassBackdrop>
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
      </GlassBackdrop>
    );
  }

  return (
    <GlassBackdrop>
      <ScrollView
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
      >
        <Stack gap={5}>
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

          {load.items.length === 0 ? (
            <Surface padding={5} radiusKey="lg" variant="solid">
              <Text variant="body" tone="primary" align="center">
                {t('explore.empty')}
              </Text>
            </Surface>
          ) : (
            <Stack gap={3}>
              {load.items.map((role) => (
                <DiscoverRoleCard
                  key={role.id}
                  role={role}
                  lang={lang}
                  onPress={() =>
                    router.push({
                      pathname: '/roles/[id]',
                      params: { id: role.id, projectId: role.project.id },
                    } as never)
                  }
                />
              ))}
            </Stack>
          )}
        </Stack>
      </ScrollView>
    </GlassBackdrop>
  );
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
                  label={t(`projects.role.payOptions.${role.payStatus}`, {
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
