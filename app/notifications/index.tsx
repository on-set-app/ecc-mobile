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
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  Button,
  DrillInIcon,
  Stack,
  Surface,
  Text,
  useToast,
} from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { space } from '@/src/design/tokens';
import { ApiError } from '@/src/lib/api';
import { withAuthRoute } from '@/src/lib/route-guard';
import { safeBack } from '@/src/lib/safe-back';
import {
  listNotifications,
  markAllNotificationsAsRead,
  markNotificationAsRead,
} from '@/src/lib/notification-client';
import type { NotificationView } from '@/src/shared/dto/notification';
import { Roles } from '@/src/shared/enums';
import { useSession } from '@/src/store/session';
import { AR_INTL_LOCALE } from '@/src/lib/intl-locale';

// =============================================================================
// Notifications screen — Sprint 5.
// -----------------------------------------------------------------------------
// Merged feed for both talent + producer (the API filters by userId server-
// side). Tapping a row marks it read + deep-links to the row's actionRoute
// (/applications/:id, /bookings/:id, etc.). The read flip is optimistic so
// the unread dot disappears immediately.
//
// "Mark all as read" lives in the header next to the back button — only
// renders when there's at least one unread row.
// =============================================================================

type Load =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; items: NotificationView[]; unreadCount: number };

function NotificationsScreen() {
  const { t, i18n } = useTranslation();
  const lang: 'en' | 'ar' = i18n.language === 'en' ? 'en' : 'ar';
  const theme = useTheme(lang);
  const router = useRouter();
  const toast = useToast();
  // One merged feed for both roles, so the empty state has to know who is
  // looking — "your applications" is talent wording.
  const session = useSession();
  const isProducer =
    session.status === 'signed-in' && session.pair.user.role === Roles.PRODUCER;

  const [load, setLoad] = useState<Load>({ status: 'loading' });
  const [refreshing, setRefreshing] = useState(false);
  const hasLoadedRef = useRef(false);

  const refresh = useCallback(async () => {
    try {
      const result = await listNotifications({ limit: 50 });
      setLoad({
        status: 'ready',
        items: result.items,
        unreadCount: result.unreadCount,
      });
      hasLoadedRef.current = true;
    } catch (err) {
      if (!hasLoadedRef.current) {
        const message =
          err instanceof ApiError
            ? err.message
            : t('notifications.errors.load', {
                defaultValue: 'Could not load notifications.',
              });
        setLoad({ status: 'error', message });
      }
    }
  }, [t]);

  useFocusEffect(
    useCallback(() => {
      void refresh();
    }, [refresh]),
  );

  const onRefresh = async () => {
    setRefreshing(true);
    await refresh();
    setRefreshing(false);
  };

  const onRowPress = async (n: NotificationView) => {
    // Optimistic read flip — flip first, then call the API, revert on error.
    if (load.status === 'ready' && n.readAt === null) {
      const optimistic = load.items.map((row) =>
        row.id === n.id ? { ...row, readAt: new Date().toISOString() } : row,
      );
      setLoad({
        ...load,
        items: optimistic,
        unreadCount: Math.max(0, load.unreadCount - 1),
      });
      try {
        await markNotificationAsRead(n.id);
      } catch {
        // Re-fetch to recover canonical state. Don't toast — too noisy.
        void refresh();
      }
    }
    // Deep-link
    if (n.actionRoute) {
      router.push(n.actionRoute as never);
    }
  };

  const onMarkAllRead = async () => {
    if (load.status !== 'ready' || load.unreadCount === 0) return;
    try {
      await markAllNotificationsAsRead();
      // Optimistic full flip
      const stamped = new Date().toISOString();
      setLoad({
        ...load,
        items: load.items.map((n) =>
          n.readAt === null ? { ...n, readAt: stamped } : n,
        ),
        unreadCount: 0,
      });
    } catch (err) {
      toast.showServerError(
        err instanceof ApiError
          ? err.message
          : t('notifications.errors.markAllFailed', {
              defaultValue: 'Could not mark all as read.',
            }),
      );
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <SafeAreaView style={{ flex: 1 }}>
      {/* Header */}
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          paddingHorizontal: space[5],
          paddingTop: space[2],
          paddingBottom: space[3],
        }}
      >
        <Pressable
          onPress={() => safeBack(router, '/(tabs)/explore')}
          hitSlop={12}
          accessibilityRole="button"
          accessibilityLabel={t('common.back')}
          style={{ flexDirection: 'row', alignItems: 'center', gap: space[1] }}
        >
          <DrillInIcon direction="back" size={20} tone="secondary" />
          <Text variant="label" tone="secondary">
            {t('common.back')}
          </Text>
        </Pressable>
        {load.status === 'ready' && load.unreadCount > 0 ? (
          <Pressable
            onPress={onMarkAllRead}
            hitSlop={8}
            accessibilityRole="button"
          >
            <Text variant="label" tone="accent" weight="600">
              {t('notifications.markAllRead', {
                defaultValue: 'Mark all read',
              })}
            </Text>
          </Pressable>
        ) : null}
      </View>

      {load.status === 'loading' ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator color={theme.accent} />
        </View>
      ) : load.status === 'error' ? (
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
              {t('notifications.errors.load', {
                defaultValue: 'Could not load notifications.',
              })}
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
      ) : (
        <ScrollView
          contentContainerStyle={{
            paddingHorizontal: space[5],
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
          <Stack gap={4}>
            <Stack gap={2}>
              <Text variant="display" tone="primary">
                {t('notifications.title', { defaultValue: 'Notifications' })}
              </Text>
              {load.unreadCount > 0 ? (
                <Text variant="body" tone="secondary">
                  {t('notifications.unreadSubtitle', {
                    defaultValue: '{{count}} unread',
                    count: load.unreadCount,
                  })}
                </Text>
              ) : null}
            </Stack>

            {load.items.length === 0 ? (
              <Surface padding={5} radiusKey="lg" variant="outlined">
                <Stack gap={2} style={{ alignItems: 'center' }}>
                  <Text variant="h3" tone="primary" align="center">
                    {t('notifications.empty', {
                      defaultValue: 'No notifications yet',
                    })}
                  </Text>
                  <Text variant="body" tone="secondary" align="center">
                    {isProducer
                      ? t('notifications.emptyHintProducer', {
                          defaultValue:
                            'Updates on your projects, applicants and bookings will show up here.',
                        })
                      : t('notifications.emptyHint', {
                          defaultValue:
                            'Updates on your applications and bookings will show up here.',
                        })}
                  </Text>
                </Stack>
              </Surface>
            ) : (
              <Stack gap={2}>
                {load.items.map((n) => (
                  <NotificationRow
                    key={n.id}
                    n={n}
                    lang={lang}
                    onPress={() => onRowPress(n)}
                  />
                ))}
              </Stack>
            )}
          </Stack>
        </ScrollView>
      )}
      </SafeAreaView>
    </View>
  );
}

// =============================================================================
// NotificationRow — single feed row. Unread rows carry an accent dot + heavier
// title weight so the eye lands on them first.
// =============================================================================
function NotificationRow({
  n,
  lang,
  onPress,
}: {
  n: NotificationView;
  lang: 'en' | 'ar';
  onPress: () => void;
}) {
  const { t } = useTranslation();
  const theme = useTheme(lang);
  const isUnread = n.readAt === null;

  return (
    <Pressable
      onPress={onPress}
      hitSlop={4}
      accessibilityRole="button"
      // The unread state is only conveyed visually (accent dot + weight), so
      // surface it to screen readers through the label.
      accessibilityLabel={
        isUnread
          ? `${t('notifications.unreadA11y', { defaultValue: 'Unread' })}. ${n.title}. ${n.body}`
          : undefined
      }
    >
      <Surface padding={4} radiusKey="lg" variant="outlined">
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[3] }}>
          {/* Unread dot — only the dot tells the user "new", title weight
              already shifts to 600 below for additional emphasis. */}
          <View
            style={{
              width: 8,
              height: 8,
              borderRadius: 4,
              backgroundColor: isUnread ? theme.accent : 'transparent',
            }}
          />
          <View style={{ flex: 1, gap: 2 }}>
            <Text
              variant="label"
              tone="primary"
              weight={isUnread ? '600' : '400'}
              numberOfLines={1}
            >
              {n.title}
            </Text>
            <Text variant="body" tone="secondary" numberOfLines={2}>
              {n.body}
            </Text>
            <Text
              variant="caption"
              tone="tertiary"
              style={{ marginTop: 2 }}
              numberOfLines={1}
            >
              {formatRelative(n.createdAt, lang)}
            </Text>
          </View>
          <DrillInIcon direction="forward" size={22} />
        </View>
      </Surface>
    </Pressable>
  );
}

function formatRelative(iso: string, lang: 'en' | 'ar'): string {
  const ms = Date.now() - new Date(iso).getTime();
  const min = Math.floor(ms / 60_000);
  if (min < 1) return lang === 'ar' ? 'الآن' : 'Just now';
  if (min < 60) return lang === 'ar' ? `قبل ${min} دقيقة` : `${min}m ago`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return lang === 'ar' ? `قبل ${hr} ساعة` : `${hr}h ago`;
  const day = Math.floor(hr / 24);
  if (day < 7) return lang === 'ar' ? `قبل ${day} يوم` : `${day}d ago`;
  const date = new Date(iso);
  return date.toLocaleDateString(lang === 'ar' ? AR_INTL_LOCALE : 'en-GB', {
    day: 'numeric',
    month: 'short',
  });
}

export default withAuthRoute(NotificationsScreen);
