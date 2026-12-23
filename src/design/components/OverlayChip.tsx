import type { ReactNode } from 'react';
import { Pressable, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import Animated from 'react-native-reanimated';

import { MaterialSurface, useCapsuleRadius, useSystemPressResponse } from '@/components/ui/chrome-material';
import { MIN_TOUCH_TARGET, size, space, typography } from '../tokens';
import { useTheme } from '../theme';
import { usePressFeedback } from './Ripple';
import type { ChromeIconState } from './RoundButton';
import { Text } from './Text';

// =============================================================================
// Controls laid over a photo (ProfileOverview, ProducerHero boards):
//   OverlayChip — a small read-only label: the shot label ("Natural headshot
//                 · Nov 2026") and the "1/4" counter.
//   OverlayPill — a labelled button: "Edit photos" with its camera glyph.
// The `overlay` glass tone (DESIGN.md, Materials): the system's regular
// Liquid Glass on iOS 26+ (the pill interactive, so the glass answers the
// finger), the solid twin elsewhere. Text is ink (`text.primary`) on the
// tone's near-opaque veil, which holds AA over a black or white photo even
// with the glass set to clear (iOS 26/27). Position them
// over the photo yourself (start/end, never left/right); a long label ends
// in an ellipsis within the parent's width.
// =============================================================================

const CHIP_PADDING_VERTICAL = space[1] + 1;

export interface OverlayChipProps {
  label: string;
  /** Spoken instead of the label, e.g. "Photo 1 of 4" for "1/4". */
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
}

export function OverlayChip({ label, accessibilityLabel, style }: OverlayChipProps) {
  const capsule = useCapsuleRadius(
    typography.scale.footnote.lineHeight + 2 * CHIP_PADDING_VERTICAL,
  );
  return (
    <MaterialSurface
      tone="overlay"
      cornerRadius={capsule.cornerRadius}
      onLayout={capsule.onLayout}
      style={[
        {
          alignSelf: 'flex-start',
          maxWidth: '100%',
          paddingHorizontal: space[2] + 2,
          paddingVertical: CHIP_PADDING_VERTICAL,
        },
        style,
      ]}
    >
      <Text
        variant="footnote"
        weight="600"
        compact
        numberOfLines={1}
        accessibilityLabel={accessibilityLabel}
      >
        {label}
      </Text>
    </MaterialSurface>
  );
}

export interface OverlayPillProps
  extends Omit<PressableProps, 'style' | 'children' | 'accessibilityRole'> {
  label: string;
  /** Leading glyph; a function gets the colour for the state. */
  icon?: (state: ChromeIconState) => ReactNode;
  style?: StyleProp<ViewStyle>;
}

export function OverlayPill({
  label,
  icon,
  disabled,
  style,
  onPressIn,
  onPressOut,
  accessibilityState,
  ...rest
}: OverlayPillProps) {
  const theme = useTheme();
  // The small button's 40 visual, in a 48 hit box.
  const height = size.controlSm;
  const capsule = useCapsuleRadius(height);
  const press = usePressFeedback(capsule.cornerRadius);
  const inactive = Boolean(disabled);
  const color = inactive ? theme.text.tertiary : theme.text.primary;
  // On its own glass the system answers the touch: no ripple, no scale.
  const systemPress = useSystemPressResponse('overlay');

  return (
    <Pressable
      {...rest}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ ...accessibilityState, disabled: inactive }}
      disabled={inactive}
      onPressIn={(e) => {
        if (!systemPress) press.onPressIn(e);
        onPressIn?.(e);
      }}
      onPressOut={(e) => {
        press.onPressOut();
        onPressOut?.(e);
      }}
      // Caller style positions the pill; the 48 hit height always wins.
      style={[style, { minHeight: MIN_TOUCH_TARGET, maxWidth: '100%', justifyContent: 'center' }]}
    >
      {({ pressed: isPressed }) => (
        <Animated.View style={[press.style, { maxWidth: '100%' }]}>
          <MaterialSurface
            tone="overlay"
            shadow="float"
            pressed={isPressed}
            interactive
            cornerRadius={capsule.cornerRadius}
            onLayout={capsule.onLayout}
            style={{
              minHeight: height,
              maxWidth: '100%',
              paddingHorizontal: space[3] + 2,
              flexDirection: 'row',
              alignItems: 'center',
              gap: space[2],
            }}
          >
            {icon ? icon({ color }) : null}
            <Text variant="subhead" weight="700" compact numberOfLines={1} style={{ flexShrink: 1, color }}>
              {label}
            </Text>
            {systemPress ? null : press.layer}
          </MaterialSurface>
        </Animated.View>
      )}
    </Pressable>
  );
}
