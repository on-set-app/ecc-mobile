import type { ReactNode } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import Animated, { Easing, withTiming } from 'react-native-reanimated';

import { useMotionAllowed } from '@/hooks/use-motion-allowed';

import { SUCCESS_ENTRANCE } from '../success-moment';

// =============================================================================
// QuietFadeIn — the one entrance of a success moment (DESIGN.md, Motion;
// the rule is src/design/success-moment.ts): what it holds fades in once,
// opacity only, over `motion.duration.base` on the standard curve, when it
// mounts. No scale, no spring, no drawing. Under the system Reduce Motion
// setting, or with `play` off, it is simply there. SuccessScreen's mark and
// title, the verification icon and the seat-earned note all arrive this way.
// To play again on a later change, remount it (a new `key`).
// =============================================================================

const EASING = Easing.bezier(...SUCCESS_ENTRANCE.easing);

function quietFade() {
  'worklet';
  return {
    initialValues: { opacity: SUCCESS_ENTRANCE.fromOpacity },
    animations: { opacity: withTiming(1, { duration: SUCCESS_ENTRANCE.duration, easing: EASING }) },
  };
}

export function QuietFadeIn({
  play = true,
  style,
  children,
}: {
  /** Off: shown at once (a state restored on mount, not a change). */
  play?: boolean;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}) {
  const allowed = useMotionAllowed();
  // Always the same view, so turning motion off never remounts the content.
  return (
    <Animated.View entering={allowed && play ? quietFade : undefined} style={style}>
      {children}
    </Animated.View>
  );
}
