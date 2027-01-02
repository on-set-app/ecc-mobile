import type { ReactNode } from 'react';
import { Pressable, View, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import Animated from 'react-native-reanimated';

import { GlassGroup, MaterialSurface, useInsideSheet, useSystemPressResponse } from '@/components/ui/chrome-material';

import { MIN_TOUCH_TARGET, radius, space } from '../tokens';
import { useTheme } from '../theme';
import { usePressFeedback } from './Ripple';
import { Text } from './Text';

// =============================================================================
// Chip — a selectable pill for filters and pickers (DESIGN.md, Shared parts).
// Chips exist only where they are tappable; static labels are Tags.
// -----------------------------------------------------------------------------
//   resting  — the `pageChip` tone, ink label
//   selected — the `pageChipOn` tone (gold-tinted), amber ink label
// On the page a chip is a small glass capsule (set a row of them in a
// ChipRow, so neighbours blend as they come and go); inside a card or a
// sheet it is its opaque twin, the chip and amber fills (DESIGN.md,
// Materials; src/lib/material.ts).
//   disabled — the chip fill, muted label (a shape, not a button)
//   removable — a small cross after the label: the tap takes the value
//               out (the picked skills on the Skills page)
// Visual height 32 (28 for sm); the hit area always reaches 48.
// Inside a sheet every chip is the sheet chip (DESIGN.md, Sheets): 34 high,
// 13 semibold, the sheet's warm tint at rest and the gold soft fill when
// chosen, whatever `size` asks for, so every sheet's chips match.
// =============================================================================

/** The one chip of a sheet: height, side padding and label. */
const SHEET_CHIP = { height: 34, paddingHorizontal: space[3] + 1 } as const;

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
  const tone = selected ? 'pageChipOn' : 'pageChip';
  // On its own glass the system answers the touch: no ripple, no scale.
  const systemPress = useSystemPressResponse(disabled ? undefined : tone);
  const inSheet = useInsideSheet();
  const height = inSheet ? SHEET_CHIP.height : size === 'sm' ? 28 : 32;
  const paddingHorizontal = inSheet ? SHEET_CHIP.paddingHorizontal : size === 'sm' ? space[2] + 2 : space[3] - 1;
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
        if (!systemPress) press.onPressIn(e);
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
            tone={tone}
            pressed={pressed}
            interactive={!disabled}
            fill={disabled ? theme.chip : undefined}
            cornerRadius={height / 2}
            style={{
              minHeight: height,
              paddingHorizontal,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[1] + 2 }}>
              <Text
                variant={inSheet ? 'subhead' : 'caption'}
                weight="600"
                compact
                numberOfLines={1}
                style={{ color: ink, flexShrink: 1 }}
              >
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

/**
 * A row of chips on the page (applied filters, quick replies): one glass
 * group, so neighbouring capsules blend as they come and go. It wraps, or,
 * with `wrap={false}`, stays one line inside a horizontal scroll view.
 */
export function ChipRow({
  children,
  wrap = true,
  style,
}: {
  children: ReactNode;
  wrap?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <GlassGroup
      spacing={space[2]}
      style={[{ flexDirection: 'row', flexWrap: wrap ? 'wrap' : 'nowrap', alignItems: 'center', gap: space[2] }, style]}
    >
      {children}
    </GlassGroup>
  );
}
