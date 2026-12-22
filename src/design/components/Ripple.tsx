import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { StyleSheet, View, type GestureResponderEvent } from 'react-native';
import Animated, {
  Easing,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { useMotionAllowed } from '@/hooks/use-motion-effects';

import { motion } from '../tokens';
import { useTheme } from '../theme';

// =============================================================================
// Ripple — the press ripple on glass and on the amber primary (DESIGN.md,
// Motion): a soft circle spreads from the touch and fades. Decorative: it
// runs only when motion is allowed (system Reduce Motion off, Motion effects
// on). The pressed fill is the feedback that never moves.
//
//   const press = usePressFeedback(radius.button);
//   <Animated.View style={press.style}>
//     <Pressable onPressIn={press.onPressIn} onPressOut={press.onPressOut}>
//       …label…
//       {press.layer}
//     </Pressable>
//   </Animated.View>
// =============================================================================

/** Starting diameter of a ripple; it grows to this × RIPPLE_GROWTH. */
const RIPPLE_SEED = 12;
const RIPPLE_GROWTH = 35;
const EASE_OUT = Easing.out(Easing.quad);

interface Drop {
  readonly id: number;
  readonly x: number;
  readonly y: number;
}

function RippleDrop({ drop, colour, onDone }: { drop: Drop; colour: string; onDone: (id: number) => void }) {
  const progress = useSharedValue(0);
  // Spread once, on mount.
  useEffect(() => {
    progress.value = withTiming(1, { duration: motion.duration.ripple, easing: EASE_OUT }, (finished) => {
      if (finished) runOnJS(onDone)(drop.id);
    });
  }, [progress, onDone, drop.id]);
  const style = useAnimatedStyle(() => ({
    opacity: 1 - progress.value,
    transform: [{ scale: progress.value * RIPPLE_GROWTH }],
  }));
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        {
          position: 'absolute',
          // Physical: the touch's locationX is measured from the left edge.
          left: drop.x - RIPPLE_SEED / 2,
          top: drop.y - RIPPLE_SEED / 2,
          width: RIPPLE_SEED,
          height: RIPPLE_SEED,
          borderRadius: RIPPLE_SEED / 2,
          backgroundColor: colour,
        },
        style,
      ]}
    />
  );
}

interface RippleHandle {
  /** Call from onPressIn with the press event. */
  readonly start: (event: GestureResponderEvent) => void;
  /** Render as the last child of the pressed surface (it fills and clips to it). */
  readonly layer: ReactNode;
}

/** The ripple; `allowed` is whether motion runs (read once by the caller). */
function useRipple(cornerRadius: number, allowed: boolean): RippleHandle {
  const theme = useTheme();
  const [drops, setDrops] = useState<Drop[]>([]);
  const nextId = useRef(0);

  const start = useCallback(
    (event: GestureResponderEvent) => {
      if (!allowed) return;
      const { locationX, locationY } = event.nativeEvent;
      nextId.current += 1;
      const drop = { id: nextId.current, x: locationX, y: locationY };
      setDrops((current) => [...current, drop]);
    },
    [allowed],
  );

  const onDone = useCallback((id: number) => {
    setDrops((current) => current.filter((drop) => drop.id !== id));
  }, []);

  const layer =
    allowed && drops.length > 0 ? (
      <View
        pointerEvents="none"
        style={[StyleSheet.absoluteFill, { borderRadius: cornerRadius, overflow: 'hidden' }]}
      >
        {drops.map((drop) => (
          <RippleDrop key={drop.id} drop={drop} colour={theme.ripple} onDone={onDone} />
        ))}
      </View>
    ) : null;

  return { start, layer };
}

export interface PressFeedback {
  /** The press scale, for the Animated.View around the surface. */
  readonly style: ReturnType<typeof useAnimatedStyle>;
  readonly onPressIn: (event: GestureResponderEvent) => void;
  readonly onPressOut: () => void;
  /** The ripple layer: the last child of the surface. */
  readonly layer: ReactNode;
}

/**
 * The press feedback of a glass control or the amber primary: a ripple from
 * the touch and a slight scale while held, both only when motion is
 * allowed. Pair it with the pressed fill, which needs no motion.
 */
export function usePressFeedback(cornerRadius: number, pressScale: number = motion.pressScale): PressFeedback {
  const allowed = useMotionAllowed();
  const ripple = useRipple(cornerRadius, allowed);
  const pressed = useSharedValue(0);
  const style = useAnimatedStyle(() => ({
    transform: [{ scale: allowed ? 1 - pressed.value * (1 - pressScale) : 1 }],
  }));
  return {
    style,
    onPressIn: (event) => {
      pressed.value = withTiming(1, { duration: motion.duration.instant });
      ripple.start(event);
    },
    onPressOut: () => {
      pressed.value = withTiming(0, { duration: motion.duration.fast });
    },
    layer: ripple.layer,
  };
}
