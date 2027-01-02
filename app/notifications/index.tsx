import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, RefreshControl, View } from 'react-native';

import {
  DisclosureChevron,
  EmptyState,
  IconBox,
  ListGroup,
  RoundButton,
  Text,
  useToast,
} from '@/src/design/components';
import { CheckGlyph } from '@/src/design/icons/glyphs';
import { useTheme } from '@/src/design/theme';
import { size, space } from '@/src/design/tokens';
import { apiErrorCopy } from '@/src/lib/api-error-copy';
import { syncAppBadge } from '@/src/lib/app-badge';
import { isolate } from '@/src/lib/bidi';
import { bellRowRoute } from '@/src/lib/notice-route';
import { noticeIcon } from '@/src/lib/notice-icon';
import {
  markReadInList,
  openNotification,
  revertReadInList,
  type ReadList,
} from '@/src/lib/notification-read';
import { withAuthRoute } from '@/src/lib/route-guard';
import { useNotificationsChanged } from '@/src/lib/use-notifications-changed';
import { ACCOUNT_TAB_HREF } from '@/src/lib/route-access';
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
// side). Tapping a row deep-links to the row's actionRoute (/applications/:id,
// /bookings/:id, etc.) at once and marks it read in the background: the read
// flip is optimistic, so the unread dot disappears immediately, and a failed
// mark only brings the dot back.
//
// The design's Notifications: the header drawn in the page (round Back
// leading, the round "Mark all as read" check trailing), one flush card of
// rows, newest first, each with the icon box of what it is about
// (src/lib/notice-icon.ts), a gold dot while unread and the chevron, then
// the screen's one Notice. A root stack screen pushed over the tabs: it
// covers the tab bar, and Back returns to the tab.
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
  // Mark all read has run: the Notice says so (the design).
  const [markedAll, setMarkedAll] = useState(false);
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
  // A tapped push or a chat read marked rows read elsewhere, or the app came
  // back to the foreground: read again while this list is on screen.
  useNotificationsChanged(() => void refresh());

  const onRefresh = async () => {
    setRefreshing(true);
    await refresh();
    setRefreshing(false);
  };

  // Rows whose read mark is on its way, so a second tap sends no second POST.
  const markingRef = useRef(new Set<string>());

  // The page opens at once; the row turns read in the list and the mark goes
  // to the server behind it (src/lib/notification-read.ts). A failed mark
  // puts the dot back, quietly: no toast, and the page stays open.
  const onRowPress = (n: NotificationView) => {
    const stamp = new Date().toISOString();
    const apply = (change: (list: ReadList<NotificationView>, id: string, at: string) => ReadList<NotificationView>) =>
      setLoad((prev) => (prev.status === 'ready' ? { ...prev, ...change(prev, n.id, stamp) } : prev));
    void openNotification({
      route: bellRowRoute(n),
      needsMark: n.readAt === null && !markingRef.current.has(n.id),
      navigate: (route) => router.push(route as never),
      markLocally: () => {
        markingRef.current.add(n.id);
        apply(markReadInList);
      },
      markOnServer: () => markNotificationAsRead(n.id),
      onMarked: () => {
        markingRef.current.delete(n.id);
        void syncAppBadge();
      },
      onMarkFailed: () => {
        markingRef.current.delete(n.id);
        apply(revertReadInList);
      },
    });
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
      setMarkedAll(true);
      toast.showSuccess(t('notifications.markedRead'));
    } catch (err) {
      toast.showServerError(
        apiErrorCopy(err, t, { fallbackKey: 'notifications.errors.markAllFailed' }),
      );
    }
  };

  const unread = load.status === 'ready' ? load.unreadCount : 0;
  const onBack = () => safeBack(router, ACCOUNT_TAB_HREF);

  return (
    <SettingsPage
      title={t('notifications.title')}
      onBack={onBack}
      actions={
        // The design's round check: always there, inert while nothing is unread.
        <RoundButton
          accessibilityLabel={t('notifications.markAllRead')}
          disabled={unread === 0}
          onPress={() => void onMarkAllRead()}
        >
          {({ color }) => <CheckGlyph size={20} color={color} />}
        </RoundButton>
      }
      state={
        load.status === 'loading' ? (
          <SettingsPageState message={null} />
        ) : load.status === 'error' ? (
          <View style={{ paddingHorizontal: space[4], paddingTop: space[3] }}>
            <EmptyState
              message={load.message}
              action={{
                label: t('common.retry'),
                onPress: () => {
                  setLoad({ status: 'loading' });
                  void refresh();
                },
              }}
            />
          </View>
        ) : undefined
      }
      scrollProps={{
        refreshControl: (
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.text.secondary} />
        ),
      }}
    >
      {load.status === 'ready' && load.items.length === 0 ? (
        <EmptyState message={t(isProducer ? 'notifications.emptyHintProducer' : 'notifications.emptyHint')} />
      ) : load.status === 'ready' ? (
        // The design's one flush card, newest first.
        <ListGroup>
          {load.items.map((n) => (
            <NotificationRow key={n.id} n={n} lang={lang} onPress={() => onRowPress(n)} />
          ))}
        </ListGroup>
      ) : null}
      {/* The screen's one Notice: notifications are off on this device (with
          Turn on), or else what this list is. */}
      {load.status === 'ready' && load.items.length > 0 ? (
        <NotificationsOffTip
          placement={TipPlacements.Inbox}
          fallback={t(unread === 0 && markedAll ? 'notifications.notice.allRead' : 'notifications.notice.shownHere')}
        />
      ) : (
        <NotificationsOffTip placement={TipPlacements.Inbox} />
      )}
    </SettingsPage>
  );
}

// =============================================================================
// NotificationRow — one row of the flush card: the icon box of what it is
// about, the title, the body and when, then a gold unread dot and the
// drill-in chevron when the row leads somewhere. The label tells screen
// readers what the dot shows.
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
  const leads = bellRowRoute(n) !== null;

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={[isUnread ? t('notifications.unreadA11y') : null, n.title, n.body, stampText]
        .filter(Boolean)
        .join('. ')}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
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
        <Text variant="rowTitle" uiDirection>
          {isolate(n.title)}
        </Text>
        <Text variant="subhead" tone="secondary" numberOfLines={2} uiDirection>
          {isolate(n.body)}
        </Text>
        {stampText ? (
          <Text variant="footnote" tone="secondary" tabular numberOfLines={1}>
            {stampText}
          </Text>
        ) : null}
      </View>
      {isUnread ? (
        <View
          style={{
            width: UNREAD_DOT,
            height: UNREAD_DOT,
            borderRadius: UNREAD_DOT / 2,
            backgroundColor: theme.unread,
          }}
        />
      ) : null}
      {leads ? <DisclosureChevron /> : null}
    </Pressable>
  );
}

const UNREAD_DOT = 9;

export default withAuthRoute(NotificationsScreen);
