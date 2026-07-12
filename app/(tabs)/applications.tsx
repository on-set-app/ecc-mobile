import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  View,
} from 'react-native';

import {
  Button,
  DrillInIcon,
  GlassBackdrop,
  NotificationBell,
  Stack,
  Surface,
  Tag,
  type TagTone,
  Text,
} from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { space } from '@/src/design/tokens';
import { ApiError } from '@/src/lib/api';
import { listOwnApplications } from '@/src/lib/application-client';
import type { ApplicationView } from '@/src/shared/dto/application';
import type { ApplicationStatus } from '@/src/shared/enums';

// =============================================================================
// Talent "my applications" tab — Sprint 4 polish.
// -----------------------------------------------------------------------------
// Lists everything the talent has applied to, newest first. Each row carries
// the embedded role+project preview returned by GET /v1/applications/me, so
// no per-row fetching is needed.
//
// Tap a row → routes to the role detail screen so the talent can see the
// role they applied to (with the Apply CTA disabled if they're already in
// the application list there — handled server-side by the unique-pair
// guard which prevents re-applies).
// =============================================================================

type Load =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; items: ApplicationView[] };

// Map ApplicationStatus → Tag tone. Gold accent for "good news"
// (SHORTLISTED, BOOKED). Danger for REJECTED. Neutral for in-flight or
// terminal-without-progress (SUBMITTED, WITHDRAWN).
const STATUS_TONE: Record<ApplicationStatus, TagTone> = {
  SUBMITTED: 'neutral',
  SHORTLISTED: 'accent',
  BOOKED: 'success',
  REJECTED: 'danger',
  WITHDRAWN: 'neutral',
};

export default function MyApplicationsScreen() {
  const { t, i18n } = useTranslation();
  const lang: 'en' | 'ar' = i18n.language === 'en' ? 'en' : 'ar';
  const theme = useTheme(lang);
  const router = useRouter();
  const [load, setLoad] = useState<Load>({ status: 'idle' });
  const [refreshing, setRefreshing] = useState(false);
  const hasLoadedRef = useRef(false);

  const refresh = useCallback(async () => {
    try {
      const result = await listOwnApplications({ limit: 50 });
      setLoad({ status: 'ready', items: result.items });
      hasLoadedRef.current = true;
    } catch (err) {
      if (!hasLoadedRef.current) {
        const message =
          err instanceof ApiError ? err.message : t('applications.errors.load');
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
              {t('applications.errors.load')}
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
          paddingTop: space[5],
          paddingBottom: space[16],
          flexGrow: 1,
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
                {t('applications.myTitle')}
              </Text>
              {load.items.length > 0 ? (
                <Text variant="body" tone="secondary">
                  {t('applications.subtitle', {
                    defaultValue: 'Tap any to revisit the role.',
                  })}
                </Text>
              ) : null}
            </Stack>
            <View style={{ paddingTop: space[2] }}>
              <NotificationBell />
            </View>
          </View>

          {load.items.length === 0 ? (
            <Surface padding={5} radiusKey="lg" variant="solid">
              <Stack gap={3} style={{ alignItems: 'center' }}>
                <Text variant="h3" tone="primary" align="center">
                  {t('applications.myEmpty')}
                </Text>
                <Text variant="body" tone="secondary" align="center">
                  {t('applications.myEmptyHint')}
                </Text>
                <Button
                  label={t('explore.title')}
                  variant="primary"
                  size="md"
                  onPress={() => router.replace('/(tabs)/explore' as never)}
                />
              </Stack>
            </Surface>
          ) : (
            <Stack gap={3}>
              {load.items.map((app) => (
                <ApplicationRow
                  key={app.id}
                  app={app}
                  lang={lang}
                  onPress={() => {
                    // Sprint 9 UX: when the application has graduated
                    // into a booking (BOOKED + activeBookingId set),
                    // tap routes directly to the booking detail. Until
                    // then, tap goes to the role detail so the talent
                    // can re-read what they applied to. This makes the
                    // booking reachable without notifications and
                    // matches the "applications graduate into bookings"
                    // mental model.
                    if (
                      app.status === 'BOOKED' &&
                      app.activeBookingId
                    ) {
                      router.push({
                        pathname: '/bookings/[id]',
                        params: { id: app.activeBookingId },
                      } as never);
                      return;
                    }
                    if (app.role) {
                      router.push({
                        pathname: '/roles/[id]',
                        params: {
                          id: app.role.id,
                          projectId: app.role.projectId,
                        },
                      } as never);
                    }
                  }}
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
// ApplicationRow — single talent-side application card. Status tag in the
// top-right corner, project context line above the role title.
// =============================================================================
function ApplicationRow({
  app,
  lang,
  onPress,
}: {
  app: ApplicationView;
  lang: 'en' | 'ar';
  onPress: () => void;
}) {
  const { t } = useTranslation();
  const role = app.role;
  if (!role) return null;
  const statusLabel = t(`applications.status.${app.status}`, {
    defaultValue: app.status,
  });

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
              {role.projectTitle.toUpperCase()}
            </Text>
            <Text variant="h3" tone="primary" weight="600" numberOfLines={1}>
              {role.title}
            </Text>
            <View
              style={{
                flexDirection: 'row',
                gap: space[2],
                marginTop: 4,
                alignItems: 'center',
              }}
            >
              <Tag label={statusLabel} tone={STATUS_TONE[app.status]} />
            </View>
            {/* Sprint 9 UX: when the application has graduated into a
                booking, surface a "View booking" cue so the talent
                knows the row routes to the booking detail (not the
                role). Visually distinct from the status tag so the
                tap target intent is unambiguous. */}
            {app.status === 'BOOKED' && app.activeBookingId ? (
              <Text
                variant="caption"
                tone="accent"
                weight="600"
                style={{ marginTop: space[1], letterSpacing: 0.4 }}
              >
                {t('applications.row.viewBooking', {
                  defaultValue: 'View booking',
                })}
              </Text>
            ) : null}
          </View>
          <DrillInIcon direction="forward" size={24} />
        </View>
      </Surface>
    </Pressable>
  );
}
