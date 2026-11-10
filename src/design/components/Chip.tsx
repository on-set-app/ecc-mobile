import { Pressable, StyleSheet, type PressableProps } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { MIN_TOUCH_TARGET, motion, radius, size as controlSize, space } from '../tokens';
import { useTheme } from '../theme';
import { Text } from './Text';

// =============================================================================
// Chip — selectable pill for filters and pickers. Chips exist only where they
// are tappable (DESIGN.md); static labels are Tags or plain text.
// -----------------------------------------------------------------------------
//   resting  — surface fill + hairline control outline + ink label
//   selected — ink fill + canvas label ("ink does the selecting")
//   disabled — canvas fill + hairline + tertiary label (a shape, not a button)
// Visual height 36 (32 for sm); the hit area always reaches 48.
// =============================================================================

interface Props extends Omit<PressableProps, 'style' | 'children'> {
  label: string;
  selected?: boolean;
  size?: 'sm' | 'md';
}

export function Chip({ label, selected = false, size = 'md', disabled, onPressIn, onPressOut, ...rest }: Props) {
  const theme = useTheme();
  const reduceMotion = useReducedMotion();
  const pressed = useSharedValue(0);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: reduceMotion ? 1 : 1 - pressed.value * 0.03 }],
  }));

  const height = size === 'sm' ? 32 : controlSize.controlSm;
  const paddingHorizontal = size === 'sm' ? space[3] : 14;

  const bg = disabled ? theme.bg : selected ? theme.text.primary : theme.surface;
  const ink = disabled ? theme.text.tertiary : selected ? theme.bg : theme.text.primary;
  const outline = selected ? theme.text.primary : disabled ? theme.border : theme.borderControl;

  // The pill keeps its drawn height; the Pressable around it reaches the
  // 48 pt hit area and hangs the difference over its neighbours through a
  // negative margin, so rows of chips keep their rhythm.
  const hitOverhang = (MIN_TOUCH_TARGET - height) / 2;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected, disabled: Boolean(disabled) }}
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
        minHeight: MIN_TOUCH_TARGET,
        marginVertical: -hitOverhang,
        justifyContent: 'center',
      }}
      {...rest}
    >
      <Animated.View
        style={[
          {
            height,
            paddingHorizontal,
            borderRadius: radius.pill,
            backgroundColor: bg,
            borderWidth: StyleSheet.hairlineWidth,
            borderColor: outline,
            alignItems: 'center',
            justifyContent: 'center',
          },
          animatedStyle,
        ]}
      >
        <Text variant="subhead" weight={selected ? '600' : '500'} compact numberOfLines={1} style={{ color: ink }}>
          {label}
        </Text>
      </Animated.View>
    </Pressable>
  );
}
