import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import { useMotionAllowed } from '@/hooks/use-motion-allowed';
import { Notice } from '@/src/design/components';
import { motion } from '@/src/design/tokens';

// =============================================================================
// The small "seat earned" moment on Invite friends: shown when seatsTotal grew
// since this account's last visit. The design's amber note (Notice) in the
// content flow, faded in while the system allows motion, simply there under
// Reduce Motion.
// =============================================================================

export function SeatEarnedNote({ earned, seatsLeft }: { earned: number; seatsLeft: number }) {
  const { t } = useTranslation();
  const motionAllowed = useMotionAllowed();
  const message = t('referral.invite.seatEarned', { count: earned, left: seatsLeft });

  return (
    <Animated.View entering={motionAllowed ? FadeIn.duration(motion.duration.slow) : undefined}>
      <View accessible accessibilityRole="text" accessibilityLiveRegion="polite" accessibilityLabel={message}>
        <Notice message={message} />
      </View>
    </Animated.View>
  );
}
