import { useEffect, type ReactNode } from 'react';
import { ActivityIndicator } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';

import { useTheme } from '@/src/design/theme';
import { motion } from '@/src/design/tokens';

// =============================================================================
// A search screen re-reading its results (a talent type tab, the filter
// sheet, a chip removed, filters cleared): the title, search field, tabs,
// chips and the results on screen stay put. The results fade back a little
// while the new ones load, a small spinner sits in the header, and the new
// results fade in when they land. Only the first load shows a spinner alone.
// With Reduce Motion the fade is a plain switch.
// =============================================================================

/** How far the old results fade while new ones load. */
const REFRESHING_OPACITY = 0.45;

/** The results' opacity while `refreshing`, animated unless Reduce Motion is on. */
export function useResultsFade(refreshing: boolean): SharedValue<number> {
  const reduceMotion = useReducedMotion();
  const opacity = useSharedValue(1);
  useEffect(() => {
    const target = refreshing ? REFRESHING_OPACITY : 1;
    opacity.value = reduceMotion ? target : withTiming(target, { duration: motion.duration.fast });
  }, [refreshing, reduceMotion, opacity]);
  return opacity;
}

/** One result, faded with the others while they refresh. */
export function FadingResult({ opacity, children }: { opacity: SharedValue<number>; children: ReactNode }) {
  const style = useAnimatedStyle(() => ({ opacity: opacity.value }));
  return <Animated.View style={style}>{children}</Animated.View>;
}

/** The header's small sign that new results are on their way. */
export function RefreshingMark({ label }: { label: string }) {
  const theme = useTheme();
  return <ActivityIndicator size="small" color={theme.text.secondary} accessibilityLabel={label} />;
}
