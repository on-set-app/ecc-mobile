import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';

import { useTheme } from '../theme';
import { space } from '../tokens';

import { Text } from './Text';

import { ApiError } from '@/src/lib/api';
import { getUnreadNotificationCount } from '@/src/lib/notification-client';

// =============================================================================
// NotificationBell — header chip that links to /notifications.
// -----------------------------------------------------------------------------
// Polls the unread count on focus + every minute while focused. Renders an
// accent dot when count > 0 (no number — keeps the chip glanceable; precise
// count lives on the notifications screen header). Tapping opens the
// notifications list.
// =============================================================================

const POLL_MS = 60_000;

export function NotificationBell() {
  const router = useRouter();
  const theme = useTheme();
  const { t } = useTranslation();
  const [unread, setUnread] = useState(0);

  const refresh = useCallback(async () => {
    try {
      const result = await getUnreadNotificationCount();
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
        gap: space[1],
        paddingHorizontal: space[2],
        paddingVertical: space[1],
      }}
    >
      <View>
        {/* Original text glyph kept — just bumped up from h3 (18pt) to a
            custom 28pt fontSize so it reads at a glance from across the
            screen without dominating the header like the SVG bell did. */}
        <Text
          variant="h3"
          tone="primary"
          weight="600"
          style={{ fontSize: 28, lineHeight: 32 }}
        >
          ⌁
        </Text>
        {unread > 0 ? (
          <View
            style={{
              position: 'absolute',
              right: -2,
              top: -2,
              width: 10,
              height: 10,
              borderRadius: 5,
              backgroundColor: theme.accent,
              borderWidth: 1.5,
              borderColor: theme.surface,
            }}
          />
        ) : null}
      </View>
    </Pressable>
  );
}
