import { Image, type ImageSource } from 'expo-image';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

import { useMotionAllowed } from '@/hooks/use-motion-effects';

import { motion } from '../tokens';

// =============================================================================
// MotionBackdrop — a moving background image behind a calm, low-content
// screen (welcome, sign-in, success; DESIGN.md, Motion). The photo drifts
// slowly — scale 1.01 → 1.09 and a 7 pt rise over 13 s, there and back —
// and an animated image (GIF / animated WebP) plays. With Reduce Motion or
// Motion effects off it is still: `stillSource` (or the first frame) with
// no drift.
//
// Decorative only: it is hidden from screen readers and never carries text.
// Lay text over it on a surface or a scrim that holds contrast by itself.
// =============================================================================

const DRIFT_EASING = Easing.inOut(Easing.sin);

export interface MotionBackdropProps {
  /** The moving image. */
  source: ImageSource | number;
  /** A still frame for reduced motion; defaults to `source`, not playing. */
  stillSource?: ImageSource | number;
  /** Where the image is anchored when cropped (expo-image contentPosition). */
  contentPosition?: 'center' | 'top' | 'bottom';
}

export function MotionBackdrop({ source, stillSource, contentPosition = 'center' }: MotionBackdropProps) {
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

  const style = useAnimatedStyle(() => {
    const { fromScale, toScale, rise } = motion.drift;
    return {
      transform: [
        { scale: fromScale + (toScale - fromScale) * drift.value },
        { translateY: -rise * drift.value },
      ],
    };
  });

  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[StyleSheet.absoluteFill, { overflow: 'hidden' }]}
    >
      <Animated.View style={[StyleSheet.absoluteFill, allowed ? style : null]}>
        <Image
          source={allowed ? source : (stillSource ?? source)}
          autoplay={allowed}
          contentFit="cover"
          contentPosition={contentPosition}
          style={StyleSheet.absoluteFill}
          accessible={false}
        />
      </Animated.View>
    </View>
  );
}
