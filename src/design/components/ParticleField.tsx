import { useEffect, useMemo } from 'react';
import { Dimensions, StyleSheet, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
  Easing,
} from 'react-native-reanimated';

import { useTheme } from '../theme';

// =============================================================================
// ParticleField — slow ambient drift of small brand-gold dots floating
// upward. Used as a background layer behind hero forms (phone, OTP) where
// we want the screen to feel "lit" rather than static.
//
// Cheap. ~10 particles, each a Reanimated useSharedValue driving translateY
// + opacity with a long repeat cycle. No frame-by-frame React renders —
// everything happens on the worklet thread.
// =============================================================================

const DEFAULT_COUNT = 10;
const DURATION_RANGE: readonly [number, number] = [9000, 16000];

interface Particle {
  readonly leftPct: number;
  readonly size: number;
  readonly duration: number;
  readonly delayMs: number;
  readonly opacity: number;
}

interface Props {
  /** How many particles to render. Default 10. */
  count?: number;
}

export function ParticleField({ count = DEFAULT_COUNT }: Props) {
  const { height: SCREEN_H } = Dimensions.get('window');
  const reduceMotion = useReducedMotion();

  // Pseudo-random but stable across rerenders so particles don't reset their
  // positions whenever a parent re-renders.
  const particles = useMemo<Particle[]>(() => {
    return Array.from({ length: count }).map((_, i) => {
      const seed = i + 1;
      return {
        leftPct: pseudoRandom(seed * 13) * 100,
        size: 3 + pseudoRandom(seed * 17) * 5,
        duration:
          DURATION_RANGE[0] +
          pseudoRandom(seed * 23) * (DURATION_RANGE[1] - DURATION_RANGE[0]),
        delayMs: pseudoRandom(seed * 29) * DURATION_RANGE[0],
        opacity: 0.18 + pseudoRandom(seed * 31) * 0.22,
      };
    });
  }, [count]);

  // Reduced-motion: render nothing. The continuous drift is the most
  // distressing animation in the app for motion-sensitive users; opt out
  // entirely rather than try to "soften" it.
  if (reduceMotion) {
    return null;
  }

  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {particles.map((p, i) => (
        <Particle key={i} spec={p} screenHeight={SCREEN_H} />
      ))}
    </View>
  );
}

function Particle({
  spec,
  screenHeight,
}: {
  spec: Particle;
  screenHeight: number;
}) {
  const theme = useTheme();
  const progress = useSharedValue(0);

  useEffect(() => {
    progress.value = 0;
    progress.value = withTiming(1, {
      duration: spec.duration,
      easing: Easing.linear,
    });
    progress.value = withRepeat(
      withTiming(1, { duration: spec.duration, easing: Easing.linear }),
      -1,
      false,
    );
  }, [progress, spec.duration]);

  const style = useAnimatedStyle(() => {
    // Drift bottom → top with a slight fade in/out so particles appear and
    // disappear gently rather than snapping at the screen edges.
    const t = (progress.value + spec.delayMs / spec.duration) % 1;
    const translateY = (1 - t) * screenHeight;
    const fadeIn = Math.min(1, t * 6); // first ~16% of the cycle
    const fadeOut = Math.min(1, (1 - t) * 6); // last ~16% of the cycle
    return {
      transform: [{ translateY }],
      opacity: spec.opacity * Math.min(fadeIn, fadeOut),
    };
  }, [screenHeight, spec.delayMs, spec.duration, spec.opacity]);

  return (
    <Animated.View
      style={[
        {
          position: 'absolute',
          left: `${spec.leftPct}%`,
          width: spec.size,
          height: spec.size,
          borderRadius: spec.size / 2,
          backgroundColor: theme.accent,
        },
        style,
      ]}
    />
  );
}

// Stable pseudo-random in [0, 1) — avoids Math.random() so particle layout
// stays the same across hot reloads. Mulberry-ish hash, good enough for
// scattering ~10 dots.
function pseudoRandom(seed: number): number {
  let t = (seed * 0x6d2b79f5) >>> 0;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return (((t ^ (t >>> 14)) >>> 0) % 100000) / 100000;
}
