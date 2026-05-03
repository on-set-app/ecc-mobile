import { View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useEffect } from 'react';

import { radius } from '../tokens';
import { useTheme } from '../theme';

interface Props {
  value: number;
  max?: number;
  height?: number;
}

export function ProgressBar({ value, max = 1, height = 4 }: Props) {
  const theme = useTheme();
  const pct = useSharedValue(0);

  useEffect(() => {
    const next = Math.max(0, Math.min(1, value / max));
    pct.value = withTiming(next, { duration: 240 });
  }, [value, max, pct]);

  const fillStyle = useAnimatedStyle(() => ({
    width: `${pct.value * 100}%`,
  }));

  return (
    <View
      style={{
        height,
        width: '100%',
        backgroundColor: theme.border,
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
