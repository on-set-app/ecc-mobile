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
  Button,
  NativeHeader,
  Stack,
  Text,
  useToast,
} from '@/src/design/components';
import { StateIllustration } from '@/src/design/illustrations/StateIllustration';
import { useTheme } from '@/src/design/theme';
import { radius, size, space } from '@/src/design/tokens';
import { apiErrorCopy } from '@/src/lib/api-error-copy';
import { syncAppBadge } from '@/src/lib/app-badge';
import { isolate } from '@/src/lib/bidi';
import { bellRowRoute } from '@/src/lib/notice-route';
import { calendarDaysAgo } from '@/src/lib/chat-time';
import { withAuthRoute } from '@/src/lib/route-guard';
import { listStamp } from '@/src/screens/messaging/list-stamp';
import { TipPlacements } from '@/src/lib/notification-tip';
import { NotificationsOffTip } from '@/src/screens/notifications/NotificationsOffTip';
import {
  listNotifications,
  markAllNotificationsAsRead,
  markNotificationAsRead,
} from '@/src/lib/notification-client';
import type { NotificationView } from '@/src/shared/dto/notification';
import { Roles } from '@/src/shared/enums';
import { useSession } from '@/src/store/session';

// =============================================================================
// Notifications screen — Sprint 5.
// -----------------------------------------------------------------------------
// Merged feed for both talent + producer (the API filters by userId server-
// side). Tapping a row marks it read + deep-links to the row's actionRoute
// (/applications/:id, /bookings/:id, etc.). The read flip is optimistic so
// the unread dot disappears immediately.
//
// ON-SET 2: native header with "Mark all read" in its trailing slot (only
// while something is unread). Rows are an inset grouped list under Today /
// This week / Earlier; unread = semibold title + tally dot.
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
          apiErrorCopy(err, t, { fallbackKey: 'notifications.errors.load' });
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
        void syncAppBadge();
      } catch {
        // Re-fetch to recover canonical state. Don't toast — too noisy.
        void refresh();
      }
    }
    // Deep-link
    const route = bellRowRoute(n);
    if (route !== null) {
      router.push(route as never);
    }
  };

  const onMarkAllRead = async () => {
    if (load.status !== 'ready' || load.unreadCount === 0) return;
    try {
      await markAllNotificationsAsRead();
      void syncAppBadge();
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
        apiErrorCopy(err, t, { fallbackKey: 'notifications.errors.markAllFailed' }),
      );
    }
  };

  const unread = load.status === 'ready' ? load.unreadCount : 0;
  const markAllAction = {
    label: t('notifications.markAllRead', { defaultValue: 'Read all' }),
    onPress: () => void onMarkAllRead(),
  };

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      {/* "Read all" sits in the native bar's trailing slot, so the
          title stays centred whatever the label's length. */}
      <NativeHeader
        title={t('notifications.title', { defaultValue: 'Notifications' })}
        rightAction={unread > 0 ? markAllAction : undefined}
      />

      {load.status === 'loading' ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator color={theme.text.secondary} />
        </View>
      ) : load.status === 'error' ? (
        <View
          style={{
            flex: 1,
            alignItems: 'center',
            justifyContent: 'center',
            paddingHorizontal: space[6],
          }}
        >
          <Stack gap={3} style={{ alignItems: 'center' }}>
            <Text variant="headline" align="center">
              {t('notifications.errors.load', {
                defaultValue: 'Could not load notifications.',
              })}
            </Text>
            <Text variant="callout" tone="secondary" align="center">
              {load.message}
            </Text>
            <Button
              label={t('explore.retry')}
              variant="secondary"
              onPress={() => {
                setLoad({ status: 'loading' });
                void refresh();
              }}
            />
          </Stack>
        </View>
      ) : (
        <ScrollView
          contentInsetAdjustmentBehavior="automatic"
          contentContainerStyle={{
            paddingHorizontal: space[4],
            paddingTop: space[2],
            paddingBottom: space[16],
            flexGrow: 1,
          }}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              tintColor={theme.text.secondary}
            />
          }
        >
          {/* C2: while notifications are off, say so above the feed. */}
          <NotificationsOffTip placement={TipPlacements.Inbox} style={{ marginBottom: space[4] }} />
          {load.items.length === 0 ? (
            <View
              style={{
                flex: 1,
                alignItems: 'center',
                justifyContent: 'center',
                paddingHorizontal: space[6],
                paddingVertical: space[16],
              }}
            >
              <Stack gap={2} style={{ alignItems: 'center' }}>
                <StateIllustration kind="quiet-on-set" />
                <Text variant="headline" align="center">
                  {t('notifications.empty', {
                    defaultValue: 'No notifications yet',
                  })}
                </Text>
                <Text variant="callout" tone="secondary" align="center">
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
            </View>
          ) : (
            <Stack gap={6}>
              {groupByAge(load.items).map((group) => (
                <Stack key={group.key} gap={2}>
                  <Text
                    variant="headline"
                    accessibilityRole="header"
                    style={{ paddingHorizontal: space[1] }}
                  >
                    {t(`notifications.group.${group.key}`)}
                  </Text>
                  <View
                    style={{
                      backgroundColor: theme.surface,
                      borderRadius: radius.lg,
                      overflow: 'hidden',
                    }}
                  >
                    {group.items.map((n, i) => (
                      <NotificationRow
                        key={n.id}
                        n={n}
                        lang={lang}
                        first={i === 0}
                        onPress={() => onRowPress(n)}
                      />
                    ))}
                  </View>
                </Stack>
              ))}
            </Stack>
          )}
        </ScrollView>
      )}
    </View>
  );
}

// =============================================================================
// Grouping — Today / This week / Earlier, in feed order (newest first).
// =============================================================================

type AgeGroupKey = 'today' | 'week' | 'earlier';
const WEEK_DAYS = 7;

function ageGroupOf(iso: string): AgeGroupKey {
  const ago = calendarDaysAgo(iso);
  if (ago <= 0) return 'today';
  if (ago < WEEK_DAYS) return 'week';
  return 'earlier';
}

function groupByAge(items: NotificationView[]): { key: AgeGroupKey; items: NotificationView[] }[] {
  const order: AgeGroupKey[] = ['today', 'week', 'earlier'];
  return order
    .map((key) => ({ key, items: items.filter((n) => ageGroupOf(n.createdAt) === key) }))
    .filter((group) => group.items.length > 0);
}

// =============================================================================
// NotificationRow — one row of a grouped list. Unread rows set the title in
// semibold and carry the tally dot under the time (tally red is reserved for
// unread badges); the label tells screen readers what the dot shows.
// =============================================================================
function NotificationRow({
  n,
  lang,
  first,
  onPress,
}: {
  n: NotificationView;
  lang: 'en' | 'ar';
  first: boolean;
  onPress: () => void;
}) {
  const { t } = useTranslation();
  const theme = useTheme(lang);
  const isUnread = n.readAt === null;
  const stampText = listStamp(n.createdAt, lang, t);

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={[
        isUnread ? t('notifications.unreadA11y', { defaultValue: 'Unread' }) : null,
        n.title,
        n.body,
        stampText,
      ]
        .filter(Boolean)
        .join('. ')}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: space[3],
        paddingHorizontal: space[4],
        paddingVertical: space[3],
        minHeight: size.row,
        backgroundColor: pressed ? theme.pressedFill : 'transparent',
        borderTopWidth: first ? 0 : StyleSheet.hairlineWidth,
        borderTopColor: theme.border,
      })}
    >
      <View style={{ flex: 1, gap: 2 }}>
        {/* The server writes these lines in the account's language; isolate
            them so a line in the other script keeps its punctuation on its
            own end instead of the paragraph's. */}
        <Text variant="callout" weight={isUnread ? '600' : '400'} uiDirection>
          {isolate(n.title)}
        </Text>
        <Text variant="subhead" tone="secondary" numberOfLines={2} uiDirection>
          {isolate(n.body)}
        </Text>
      </View>
      <View style={{ alignItems: 'flex-end', gap: space[2], paddingTop: 2 }}>
        <Text variant="footnote" tone="tertiary" tabular numberOfLines={1}>
          {stampText}
        </Text>
        {isUnread ? (
          <View
            style={{
              width: UNREAD_DOT,
              height: UNREAD_DOT,
              borderRadius: UNREAD_DOT / 2,
              backgroundColor: theme.tally,
            }}
          />
        ) : null}
      </View>
    </Pressable>
  );
}

const UNREAD_DOT = 9;

export default withAuthRoute(NotificationsScreen);
