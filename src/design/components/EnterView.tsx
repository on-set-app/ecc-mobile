import type { ReactNode } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import Animated, { Easing, withTiming } from 'react-native-reanimated';

import { useMotionAllowed } from '@/hooks/use-motion-allowed';

import { motion } from '../tokens';

// =============================================================================
// EnterView — the screen enter animation (DESIGN.md, Motion): content rises
// 12 pt, from 98.8% scale and transparent, over 380 ms on the enter curve,
// once, when the screen mounts. Decorative: with Reduce Motion or Motion
// effects off the content is simply there. ScreenShell wraps every screen
// in it; a screen with its own root uses it directly.
// =============================================================================

const ENTER_EASING = Easing.bezier(...motion.easing.enter);

function screenEnter() {
  'worklet';
  const timing = { duration: motion.duration.slow, easing: ENTER_EASING };
  return {
    initialValues: {
      opacity: 0,
      transform: [{ translateY: motion.enter.translateY }, { scale: motion.enter.scale }],
    },
    animations: {
      opacity: withTiming(1, timing),
      transform: [{ translateY: withTiming(0, timing) }, { scale: withTiming(1, timing) }],
    },
  };
}

export function EnterView({ style, children }: { style?: StyleProp<ViewStyle>; children: ReactNode }) {
  const allowed = useMotionAllowed();
  // Always the same view, so turning motion off never remounts the screen.
  return (
    <Animated.View entering={allowed ? screenEnter : undefined} style={style}>
      {children}
    </Animated.View>
  );
}
