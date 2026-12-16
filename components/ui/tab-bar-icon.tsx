import { useIsFocused } from 'expo-router';
import type { AnimationSpec } from 'expo-symbols';
import { useEffect, useState } from 'react';
import { Platform, type ColorValue } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';

import { IconSymbol } from '@/components/ui/icon-symbol';
import {
  ICON_SELECT_MOTION,
  iconSelectMotion,
  IconMotions,
  type IconMotion,
} from '@/src/lib/icon-motion';
import { tabIconName, type TabIconRoute } from '@/src/lib/tab-icons';

// =============================================================================
// TabBarIcon — a tab's symbol, with the select effect from
// docs/design/motion-guideline.md.
// -----------------------------------------------------------------------------
// The navigator draws every tab icon TWICE, stacked: an "active" layer
// (focused: true, ink) and an "inactive" layer (focused: false, secondary),
// and flips their opacity. So `focused` here says which layer this is, never
// whether the tab is selected; the real selection comes from useIsFocused().
// Only the active layer moves, once, on the unselected → selected edge.
// =============================================================================

const SYMBOL_BOUNCE: AnimationSpec = { effect: { type: 'bounce' } };

export function TabBarIcon({
  route,
  focused,
  color,
  size,
}: {
  route: TabIconRoute;
  /** Which of the navigator's two stacked layers this is. */
  focused: boolean;
  color: ColorValue;
  size: number;
}) {
  const selected = useIsFocused();
  const reduceMotion = useReducedMotion();
  const scale = useSharedValue(1);

  const [wasSelected, setWasSelected] = useState(selected);
  // `plays` counts selections so the same effect twice in a row still re-runs.
  const [motion, setMotion] = useState<{ kind: IconMotion; plays: number }>({
    kind: IconMotions.None,
    plays: 0,
  });

  // Derived during render (not in an effect) so the effect is attached in the
  // same commit that reveals the active layer.
  if (wasSelected !== selected) {
    setWasSelected(selected);
    // The inactive layer never moves, so it has nothing to record.
    if (focused) {
      const kind = iconSelectMotion({
        platform: Platform.OS,
        reduceMotion,
        wasSelected,
        isSelected: selected,
      });
      setMotion((current) => ({ kind, plays: current.plays + 1 }));
    }
  }

  useEffect(() => {
    if (motion.kind === IconMotions.ScaleSpring) {
      scale.set(ICON_SELECT_MOTION.springFromScale);
      scale.set(
        withSpring(1, {
          duration: ICON_SELECT_MOTION.springDurationMs,
          dampingRatio: ICON_SELECT_MOTION.springDampingRatio,
        }),
      );
      return undefined;
    }
    if (motion.kind === IconMotions.SymbolBounce) {
      // Detach the effect once it has played: expo-symbols replays an
      // attached effect on every later prop update (a theme change, say).
      const timer = setTimeout(() => {
        setMotion((current) =>
          current.plays === motion.plays ? { ...current, kind: IconMotions.None } : current,
        );
      }, ICON_SELECT_MOTION.symbolEffectWindowMs);
      return () => clearTimeout(timer);
    }
    return undefined;
  }, [motion, scale]);

  const animatedStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }));

  return (
    <Animated.View style={animatedStyle}>
      <IconSymbol
        size={size}
        name={tabIconName(route, focused)}
        color={color}
        animationSpec={motion.kind === IconMotions.SymbolBounce ? SYMBOL_BOUNCE : undefined}
      />
    </Animated.View>
  );
}
