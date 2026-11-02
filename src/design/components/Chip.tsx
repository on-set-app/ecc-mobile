import { Pressable, StyleSheet, type PressableProps } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { MIN_TOUCH_TARGET, motion, radius, space } from '../tokens';
import { useTheme } from '../theme';
import { Text } from './Text';

// =============================================================================
// Chip — interactive selectable pill (filters, toggles).
// -----------------------------------------------------------------------------
// ON-SET chip language:
//   resting  — theme.chip fill (third neutral) + secondary ink, ~12.5px/600
//   selected — theme.accent fill + white ink
//   disabled — chip fill + tertiary ink (state swap, no opacity fade)
// =============================================================================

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

  // Q2.11 (T-04): a disabled chip used to differ from a live one only in
  // ink (tertiary vs secondary) on the same chip fill, so the future months
  // in the photo-date sheet read as ordinary options — a tap that did
  // nothing looked like a broken sheet. A disabled chip now sits on the
  // screen background with a hairline outline: a shape, not a button. No
  // opacity fade — flat surfaces never go translucent (see Button).
  const bg = disabled ? theme.bg : selected ? theme.accent : theme.chip;
  const ink = disabled
    ? theme.text.tertiary
    : selected
      ? theme.accentContrast
      : theme.text.secondary;

  // N-7: the pill keeps its drawn height (32 / 38); the Pressable around it
  // is 44 pt tall and hangs the difference over its neighbours through a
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
            borderWidth: disabled ? StyleSheet.hairlineWidth : 0,
            borderColor: theme.border,
            alignItems: 'center',
            justifyContent: 'center',
          },
          animatedStyle,
        ]}
      >
        <Text
          variant={size === 'sm' ? 'label' : 'bodySm'}
          weight="600"
          compact
          style={{ color: ink }}
        >
          {label}
        </Text>
      </Animated.View>
    </Pressable>
  );
}
