import { Pressable, StyleSheet, type PressableProps } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { motion, radius, space } from '../tokens';
import { useTheme } from '../theme';
import { GlassSurface } from './Glass';
import { Text } from './Text';

interface Props extends Omit<PressableProps, 'style' | 'children'> {
  label: string;
  selected?: boolean;
  size?: 'sm' | 'md';
}

export function Chip({ label, selected = false, size = 'md', disabled, onPressIn, onPressOut, ...rest }: Props) {
  const theme = useTheme();
  const pressed = useSharedValue(0);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: 1 - pressed.value * 0.03 }],
  }));

  const height = size === 'sm' ? 32 : 38;
  const paddingHorizontal = size === 'sm' ? space[3] : space[4];

  const Inner = (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      disabled={disabled}
      onPressIn={(e) => {
        pressed.value = withTiming(1, { duration: motion.duration.instant });
        onPressIn?.(e);
      }}
      onPressOut={(e) => {
        pressed.value = withTiming(0, { duration: motion.duration.fast });
        onPressOut?.(e);
      }}
      style={{
        height,
        paddingHorizontal,
        alignItems: 'center',
        justifyContent: 'center',
        opacity: disabled ? 0.4 : 1,
      }}
      {...rest}
    >
      <Text
        variant={size === 'sm' ? 'caption' : 'label'}
        tone={selected ? 'accent' : 'primary'}
        weight={selected ? '600' : '500'}
      >
        {label}
      </Text>
    </Pressable>
  );

  return (
    <Animated.View style={animatedStyle}>
      <GlassSurface
        radiusKey="pill"
        intensity="sm"
        tintStrength={selected ? 'strong' : 'soft'}
        sheen
        bordered
        accentGlow={selected}
        style={selected ? { borderColor: theme.accent, borderWidth: 1 } : undefined}
      >
        {Inner}
      </GlassSurface>
    </Animated.View>
  );
}
