import { useRoute } from 'expo-router';
import { useNavigationState } from 'expo-router/react-navigation';
import type { AnimationSpec } from 'expo-symbols';
import { useEffect, useState } from 'react';
import { Platform, type ColorValue } from 'react-native';
import Animated, {
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';

import { IconSymbol } from '@/components/ui/icon-symbol';
import { useReduceMotion } from '@/hooks/use-reduce-motion';
import {
  ICON_SELECT_MOTION,
  iconSelectMotion,
  IconMotions,
  isTabSelected,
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
// whether the tab is selected.
//
// The real selection is read from the TAB NAVIGATOR's state (its focused
// route key against this item's route key). Not useIsFocused(): screen focus
// also drops and returns when a pushed screen or modal covers the tabs, which
// would bounce the icon though no tab was selected. Inside a bar item,
// useNavigationState is the tabs' own state (the bar renders inside the tab
// navigator's content) and useRoute is the item's tab route (BottomTabBar
// wraps each item in a NavigationProvider).
//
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
  const routeKey = useRoute().key;
  const focusedRouteKey = useNavigationState((state) => state.routes[state.index]?.key);
  const selected = isTabSelected({ focusedRouteKey, routeKey });
  const reduceMotion = useReduceMotion();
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
          // Reduce Motion is already decided, live, by iconSelectMotion;
          // Reanimated's own check is a start-time snapshot.
          reduceMotion: ReduceMotion.Never,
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
