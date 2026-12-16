import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import Animated, { FadeIn, useReducedMotion } from 'react-native-reanimated';

import { Text } from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { motion, radius, space } from '@/src/design/tokens';

// =============================================================================
// The small "seat earned" moment on Invite friends: shown when seatsTotal grew
// since this account's last visit. One accent-soft line in the content flow,
// faded in — or simply there under Reduce Motion.
// =============================================================================

export function SeatEarnedNote({ earned, seatsLeft }: { earned: number; seatsLeft: number }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const reduceMotion = useReducedMotion();
  const message = t('referral.invite.seatEarned', { count: earned, left: seatsLeft });

  return (
    <Animated.View entering={reduceMotion ? undefined : FadeIn.duration(motion.duration.slow)}>
      <View
        accessible
        accessibilityRole="text"
        accessibilityLiveRegion="polite"
        accessibilityLabel={message}
        style={{ padding: space[3], borderRadius: radius.md, backgroundColor: theme.accentSoft }}
      >
        <Text variant="subhead" style={{ color: theme.accentText }}>
          {message}
        </Text>
      </View>
    </Animated.View>
  );
}
