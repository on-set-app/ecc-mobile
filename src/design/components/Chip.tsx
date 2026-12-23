import { Pressable, type PressableProps } from 'react-native';
import Animated from 'react-native-reanimated';

import { MaterialSurface } from '@/components/ui/chrome-material';

import { MIN_TOUCH_TARGET, radius, space } from '../tokens';
import { useTheme } from '../theme';
import { usePressFeedback } from './Ripple';
import { Text } from './Text';

// =============================================================================
// Chip — a selectable pill for filters and pickers (DESIGN.md, Shared parts).
// Chips exist only where they are tappable; static labels are Tags.
// -----------------------------------------------------------------------------
//   resting  — the plain `chip` tone, ink label
//   selected — the plain amber `chipAccent` tone, amber ink label (semibold)
// Chips are content: opaque in every material, never glass.
//   disabled — the chip fill, muted label (a shape, not a button)
// Visual height 32 (28 for sm); the hit area always reaches 48.
// =============================================================================

interface Props extends Omit<PressableProps, 'style' | 'children'> {
  label: string;
  selected?: boolean;
  size?: 'sm' | 'md';
}

export function Chip({ label, selected = false, size = 'md', disabled, onPressIn, onPressOut, ...rest }: Props) {
  const theme = useTheme();
  const press = usePressFeedback(radius.pill);
  const height = size === 'sm' ? 28 : 32;
  const ink = disabled ? theme.text.tertiary : selected ? theme.accentText : theme.text.primary;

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
        press.onPressIn(e);
        onPressIn?.(e);
      }}
      onPressOut={(e) => {
        press.onPressOut();
        onPressOut?.(e);
      }}
      style={{ minHeight: MIN_TOUCH_TARGET, marginVertical: -hitOverhang, justifyContent: 'center' }}
      {...rest}
    >
      {({ pressed }) => (
        <Animated.View style={press.style}>
          <MaterialSurface
            tone={selected ? 'chipAccent' : 'chip'}
            pressed={pressed}
            fill={disabled ? theme.chip : undefined}
            cornerRadius={height / 2}
            style={{
              minHeight: height,
              paddingHorizontal: size === 'sm' ? space[2] + 2 : space[3] - 1,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Text variant="caption" compact numberOfLines={1} style={{ color: ink }}>
              {label}
            </Text>
          </MaterialSurface>
        </Animated.View>
      )}
    </Pressable>
  );
}
