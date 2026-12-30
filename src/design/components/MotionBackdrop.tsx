import { useEffect, type ReactNode } from 'react';
import { type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

import { useMotionAllowed } from '@/hooks/use-motion-allowed';

import { motion } from '../tokens';

// =============================================================================
// DriftView — the moving background's drift behind a calm, low-content
// screen (Welcome's masked photos; DESIGN.md, Motion): scale 1.01 → 1.09
// and a 7 pt rise over 13 s, there and back. Under the system Reduce Motion
// setting it is still.
//
// Decorative only: it is hidden from screen readers and never carries text.
// Lay text over it on a surface or a scrim that holds contrast by itself.
// =============================================================================

const DRIFT_EASING = Easing.inOut(Easing.sin);

/**
 * The drift alone, on whatever it holds: scale 1.01 → 1.09 and a 7 pt rise
 * over 13 s, there and back, from the centre of `style`'s box. Still with
 * the system Reduce Motion setting. Hidden from screen readers.
 */
export function DriftView({ style, children }: { style?: StyleProp<ViewStyle>; children: ReactNode }) {
  const allowed = useMotionAllowed();
  const drift = useSharedValue(0);

  useEffect(() => {
    if (!allowed) {
      cancelAnimation(drift);
      drift.value = 0;
      return;
    }
    drift.value = withRepeat(
      withTiming(1, { duration: motion.duration.drift, easing: DRIFT_EASING }),
      -1,
      true,
    );
    return () => cancelAnimation(drift);
  }, [allowed, drift]);

  const driftStyle = useAnimatedStyle(() => {
    const { fromScale, toScale, rise } = motion.drift;
    return {
      transform: [
        { scale: fromScale + (toScale - fromScale) * drift.value },
        { translateY: -rise * drift.value },
      ],
    };
  });

  return (
    <Animated.View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[style, allowed ? driftStyle : null]}
    >
      {children}
    </Animated.View>
  );
}
