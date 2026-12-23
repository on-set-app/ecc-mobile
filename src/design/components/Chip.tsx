import { Pressable, View, type PressableProps } from 'react-native';
import Svg, { Path } from 'react-native-svg';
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
//   removable — a small cross after the label: the tap takes the value
//               out (the picked skills on the Skills page)
// Visual height 32 (28 for sm); the hit area always reaches 48.
// =============================================================================

interface Props extends Omit<PressableProps, 'style' | 'children'> {
  label: string;
  selected?: boolean;
  size?: 'sm' | 'md';
  /** Draw a cross after the label: tapping the chip removes its value. */
  removable?: boolean;
}

const REMOVE_GLYPH_SIZE = 10;

export function Chip({
  label,
  selected = false,
  size = 'md',
  removable = false,
  disabled,
  onPressIn,
  onPressOut,
  ...rest
}: Props) {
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
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[1] + 2 }}>
              <Text variant="caption" compact numberOfLines={1} style={{ color: ink, flexShrink: 1 }}>
                {label}
              </Text>
              {removable ? (
                <Svg width={REMOVE_GLYPH_SIZE} height={REMOVE_GLYPH_SIZE} viewBox="0 0 24 24" fill="none">
                  <Path d="M5 5 L19 19 M19 5 L5 19" stroke={ink} strokeWidth={3} strokeLinecap="round" />
                </Svg>
              ) : null}
            </View>
          </MaterialSurface>
        </Animated.View>
      )}
    </Pressable>
  );
}
