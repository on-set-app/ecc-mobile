import FontAwesome6 from '@expo/vector-icons/FontAwesome6';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import type { HeaderButtonItem } from '../header-items';
import { useTheme } from '../theme';

import { ApiError } from '@/src/lib/api';
import { fetchUnreadCountAndSyncBadge } from '@/src/lib/app-badge';
import { useNotificationsChanged } from '@/src/lib/use-notifications-changed';
import { refreshBadges } from '@/src/store/badges';

// =============================================================================
// useNotificationBell — the bell of a tab root's navigation bar, linking to
// /notifications: pass the item to NativeHeader.
// -----------------------------------------------------------------------------
// Polls the unread count on focus + every minute while focused. While
// something is unread the bell is the badged one (iOS: the `bell.badge`
// symbol; Android: the filled bell with the gold dot) and its label says so;
// no number (the count lives on the notifications screen). While focused it
// also reads again on a return to the app and when a read mark lands
// elsewhere (a tapped push, a chat read). Each read also refreshes the
// tab bar's notification counts (src/store/badges.ts).
// =============================================================================

const POLL_MS = 60_000;
const BELL_ICON_SIZE = 19;
/** The unread dot, laid on the glyph's top-end edge (Android). */
const UNREAD_DOT = 9;
const UNREAD_DOT_INSET = -3;

export function useNotificationBell(): HeaderButtonItem {
  const router = useRouter();
  const theme = useTheme();
  const { t } = useTranslation();
  const [unread, setUnread] = useState(0);

  const refresh = useCallback(async () => {
    // The tab bar's counts ride on the same minute (shared for a few
    // seconds, so a focus right after a tab change asks once).
    void refreshBadges();
    try {
      // The one unread-count fetch: it also re-sets the app-icon badge.
      const result = await fetchUnreadCountAndSyncBadge();
      setUnread(result.unreadCount);
    } catch (err) {
      // Silent fail — the bell is decorative; better to under-count than
      // surface an error toast for what's a background poll.
      if (!(err instanceof ApiError)) return;
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void refresh();
      const id = setInterval(() => void refresh(), POLL_MS);
      return () => clearInterval(id);
    }, [refresh]),
  );
  useNotificationsChanged(() => void refresh());

  const hasUnread = unread > 0;
  return {
    type: 'button',
    label: hasUnread ? t('notifications.bellA11yUnread') : t('notifications.bellA11y'),
    sf: hasUnread ? 'bell.badge' : 'bell',
    glyph: (color) => (
      <View>
        {/* The FontAwesome6 bell the design system already uses; filled while something is unread. */}
        <FontAwesome6 name={'bell' as never} solid={hasUnread} size={BELL_ICON_SIZE} color={color} />
        {hasUnread ? (
          <View
            pointerEvents="none"
            style={{
              position: 'absolute',
              end: UNREAD_DOT_INSET,
              top: UNREAD_DOT_INSET,
              width: UNREAD_DOT,
              height: UNREAD_DOT,
              borderRadius: UNREAD_DOT / 2,
              backgroundColor: theme.unread,
              borderWidth: 1.5,
              borderColor: theme.bg,
            }}
          />
        ) : null}
      </View>
    ),
    onPress: () => router.push('/notifications'),
  };
}
