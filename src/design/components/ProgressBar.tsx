import { View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useEffect } from 'react';

import { motion, radius } from '../tokens';
import { useTheme } from '../theme';

// =============================================================================
// ProgressBar — a determinate bar (profile completeness, upload, wizard step).
// Track is the chip neutral; the fill is Slate Amber — a FILL, which is what
// amber is for (DESIGN.md). Announced as a progress bar with its percentage.
// =============================================================================

interface Props {
  value: number;
  max?: number;
  height?: number;
  /** Screen-reader name ("Uploading headshot"). */
  accessibilityLabel?: string;
}

export function ProgressBar({ value, max = 1, height = 4, accessibilityLabel }: Props) {
  const theme = useTheme();
  const pct = useSharedValue(0);
  const ratio = Math.max(0, Math.min(1, value / max));

  useEffect(() => {
    pct.value = withTiming(ratio, { duration: motion.duration.base });
  }, [ratio, pct]);

  const fillStyle = useAnimatedStyle(() => ({
    width: `${pct.value * 100}%`,
  }));

  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={accessibilityLabel}
      accessibilityValue={{ min: 0, max: 100, now: Math.round(ratio * 100) }}
      style={{
        height,
        width: '100%',
        backgroundColor: theme.chip,
        borderRadius: radius.pill,
        overflow: 'hidden',
      }}
    >
      <Animated.View
        style={[
          { height: '100%', backgroundColor: theme.accent, borderRadius: radius.pill },
          fillStyle,
        ]}
      />
    </View>
  );
}
