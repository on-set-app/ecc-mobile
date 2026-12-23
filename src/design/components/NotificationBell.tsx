import FontAwesome6 from '@expo/vector-icons/FontAwesome6';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { useTheme } from '../theme';
import { RoundButton } from './RoundButton';

import { ApiError } from '@/src/lib/api';
import { fetchUnreadCountAndSyncBadge } from '@/src/lib/app-badge';
import { useNotificationsChanged } from '@/src/lib/use-notifications-changed';

// =============================================================================
// NotificationBell — the round glass bell of a tab root's header, linking to
// /notifications.
// -----------------------------------------------------------------------------
// Polls the unread count on focus + every minute while focused. Renders a
// gold unread dot (`unread`) when count > 0 (no number — keeps the chip glanceable; precise
// count lives on the notifications screen header). Tapping opens the
// notifications list. While focused it also reads again on a return to the
// app and when a read mark lands elsewhere (a tapped push, a chat read).
// =============================================================================

const POLL_MS = 60_000;
const BELL_ICON_SIZE = 19;
/** The unread dot, laid on the round button's top-end edge. */
const UNREAD_DOT = 10;
const UNREAD_DOT_INSET = 3;

export function NotificationBell() {
  const router = useRouter();
  const theme = useTheme();
  const { t } = useTranslation();
  const [unread, setUnread] = useState(0);

  const refresh = useCallback(async () => {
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

  return (
    <View>
      <RoundButton
        onPress={() => router.push('/notifications')}
        accessibilityLabel={
          unread > 0 ? t('notifications.bellA11yUnread') : t('notifications.bellA11y')
        }
      >
        {({ color }) => (
          // The FontAwesome6 bell the design system already uses (RatingStars,
          // SocialIcon); filled while something is unread.
          <FontAwesome6 name={'bell' as never} solid={unread > 0} size={BELL_ICON_SIZE} color={color} />
        )}
      </RoundButton>
      {unread > 0 ? (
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
  );
}
