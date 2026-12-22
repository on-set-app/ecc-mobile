import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, RefreshControl, View } from 'react-native';

import {
  IconBox,
  ListGroup,
  RoundButton,
  Stack,
  Text,
  useToast,
} from '@/src/design/components';
import { CheckGlyph } from '@/src/design/icons/glyphs';
import { StateIllustration } from '@/src/design/illustrations/StateIllustration';
import { useTheme } from '@/src/design/theme';
import { size, space } from '@/src/design/tokens';
import { apiErrorCopy } from '@/src/lib/api-error-copy';
import { syncAppBadge } from '@/src/lib/app-badge';
import { isolate } from '@/src/lib/bidi';
import { bellRowRoute } from '@/src/lib/notice-route';
import { noticeIcon } from '@/src/lib/notice-icon';
import { calendarDaysAgo } from '@/src/lib/chat-time';
import { withAuthRoute } from '@/src/lib/route-guard';
import { safeBack } from '@/src/lib/safe-back';
import { listStamp } from '@/src/screens/messaging/list-stamp';
import { TipPlacements } from '@/src/lib/notification-tip';
import { NotificationsOffTip } from '@/src/screens/notifications/NotificationsOffTip';
import { SettingsPage, SettingsPageState } from '@/src/screens/settings/SettingsPage';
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
// The header is drawn in the page: round Back leading, and a round "Mark
// all read" button trailing while something is unread. Rows are grouped
// lists under Today / This week / Earlier, each row with the icon box of
// what it is about (src/lib/notice-icon.ts); unread = semibold title + tally
// dot.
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
      toast.showSuccess(t('notifications.markedRead'));
    } catch (err) {
      toast.showServerError(
        apiErrorCopy(err, t, { fallbackKey: 'notifications.errors.markAllFailed' }),
      );
    }
  };

  const unread = load.status === 'ready' ? load.unreadCount : 0;
  const onBack = () => safeBack(router, '/(tabs)');

  return (
    <SettingsPage
      title={t('notifications.title')}
      onBack={onBack}
      actions={
        unread > 0 ? (
          <RoundButton accessibilityLabel={t('notifications.markAllRead')} onPress={() => void onMarkAllRead()}>
            {({ color }) => <CheckGlyph size={20} color={color} />}
          </RoundButton>
        ) : undefined
      }
      state={
        load.status === 'loading' ? (
          <SettingsPageState message={null} />
        ) : load.status === 'error' ? (
          <SettingsPageState
            title={t('notifications.errors.load')}
            message={load.message}
            retryLabel={t('common.retry')}
            onRetry={() => {
              setLoad({ status: 'loading' });
              void refresh();
            }}
          />
        ) : undefined
      }
      scrollProps={{
        refreshControl: (
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.text.secondary} />
        ),
      }}
    >
      {/* C2: while notifications are off, say so above the feed. */}
      <NotificationsOffTip placement={TipPlacements.Inbox} />
      {load.status === 'ready' && load.items.length === 0 ? (
        <Stack gap={2} style={{ alignItems: 'center', paddingVertical: space[12], paddingHorizontal: space[2] }}>
          <StateIllustration kind="quiet-on-set" />
          <Text variant="headline" align="center">
            {t('notifications.empty')}
          </Text>
          <Text variant="callout" tone="secondary" align="center">
            {t(isProducer ? 'notifications.emptyHintProducer' : 'notifications.emptyHint')}
          </Text>
        </Stack>
      ) : load.status === 'ready' ? (
        groupByAge(load.items).map((group) => (
          <ListGroup key={group.key} header={t(`notifications.group.${group.key}`)}>
            {group.items.map((n) => (
              <NotificationRow key={n.id} n={n} lang={lang} onPress={() => void onRowPress(n)} />
            ))}
          </ListGroup>
        ))
      ) : null}
    </SettingsPage>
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
// NotificationRow — one row of a grouped list: the icon box, title and body,
// the time and the unread dot trailing. Unread rows set the title in
// semibold and carry the tally dot under the time (tally red is reserved for
// unread badges); the label tells screen readers what the dot shows.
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
  const stampText = listStamp(n.createdAt, lang, t);

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={[isUnread ? t('notifications.unreadA11y') : null, n.title, n.body, stampText]
        .filter(Boolean)
        .join('. ')}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: space[3],
        paddingHorizontal: space[3] + 2,
        paddingVertical: space[3] + 1,
        minHeight: size.row,
        backgroundColor: pressed ? theme.pressedFill : 'transparent',
      })}
    >
      <IconBox name={noticeIcon(n.type)} />
      <View style={{ flex: 1, gap: 2 }}>
        {/* The server writes these lines in the account's language; isolate
            them so a line in the other script keeps its punctuation on its
            own end instead of the paragraph's. */}
        <Text variant="rowTitle" weight={isUnread ? '600' : '400'} uiDirection>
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
