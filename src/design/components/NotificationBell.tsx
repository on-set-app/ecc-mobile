import FontAwesome6 from '@expo/vector-icons/FontAwesome6';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';

import { useTheme } from '../theme';
import { MIN_TOUCH_TARGET, space } from '../tokens';

import { ApiError } from '@/src/lib/api';
import { fetchUnreadCountAndSyncBadge } from '@/src/lib/app-badge';

// =============================================================================
// NotificationBell — header chip that links to /notifications.
// -----------------------------------------------------------------------------
// Polls the unread count on focus + every minute while focused. Renders an
// tally-red unread dot when count > 0 (no number — keeps the chip glanceable; precise
// count lives on the notifications screen header). Tapping opens the
// notifications list.
// =============================================================================

const POLL_MS = 60_000;
const BELL_ICON_SIZE = 22;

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

  return (
    <Pressable
      onPress={() => router.push('/notifications')}
      hitSlop={12}
      accessibilityRole="button"
      accessibilityLabel={
        unread > 0 ? t('notifications.bellA11yUnread') : t('notifications.bellA11y')
      }
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: space[1],
        minWidth: MIN_TOUCH_TARGET,
        minHeight: MIN_TOUCH_TARGET,
      }}
    >
      <View>
        {/* Real bell glyph from the FontAwesome6 set the design system already
            uses (RatingStars, SocialIcon). Sized to match the header settings
            gear so the two header affordances read as a pair. */}
        <FontAwesome6
          name={'bell' as never}
          solid={unread > 0}
          size={BELL_ICON_SIZE}
          color={theme.text.primary}
        />
        {unread > 0 ? (
          <View
            style={{
              position: 'absolute',
              end: -2,
              top: -2,
              width: 10,
              height: 10,
              borderRadius: 5,
              backgroundColor: theme.tally,
              borderWidth: 1.5,
              borderColor: theme.bg,
            }}
          />
        ) : null}
      </View>
    </Pressable>
  );
}
