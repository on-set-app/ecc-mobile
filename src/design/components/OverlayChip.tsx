import { useCallback, useState, type ReactNode } from 'react';
import {
  Pressable,
  type LayoutChangeEvent,
  type PressableProps,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { ChromeSurface, useFloatingChromeKind } from '@/components/ui/chrome-material';
import { roundButtonMetrics, RoundButtonSizes } from '../../lib/floating-chrome';
import { MIN_TOUCH_TARGET, motion, space, typography } from '../tokens';
import { useTheme } from '../theme';
import type { ChromeIconState } from './RoundButton';
import { Text } from './Text';

// =============================================================================
// Controls laid over a photo (ProfileOverview, ProducerHero boards):
//   OverlayChip — a small read-only label: the shot label ("Natural headshot
//                 · Nov 2026") and the "1/4" counter.
//   OverlayPill — a labelled button: "Edit photos" with its camera glyph.
// Floating chrome (DESIGN.md, Materials): Liquid Glass on iOS 26+, the solid
// `surface` twin with the float shadow elsewhere. Text is ink
// (`text.primary`): on the solid fill, and on glass over the translucent
// `chromeVeil` floor ChromeSurface lays under it, which holds AA over a
// black or white photo even with glass set to clear (iOS 27). Position them
// over the photo yourself (start/end, never left/right); a long label ends
// in an ellipsis within the parent's width.
// =============================================================================

const CHIP_PADDING_VERTICAL = space[2];

/**
 * A capsule's corner radius: half its laid-out height, so the ends stay true
 * semicircles when Dynamic Type or Arabic marks make it taller. Glass draws
 * its edge from this radius, so a clamped 999 is not an option.
 */
function useCapsuleRadius(initialHeight: number) {
  const [height, setHeight] = useState(initialHeight);
  const onLayout = useCallback((e: LayoutChangeEvent) => {
    setHeight(Math.round(e.nativeEvent.layout.height));
  }, []);
  return { cornerRadius: height / 2, onLayout };
}

export interface OverlayChipProps {
  label: string;
  /** Spoken instead of the label, e.g. "Photo 1 of 4" for "1/4". */
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
}

export function OverlayChip({ label, accessibilityLabel, style }: OverlayChipProps) {
  const kind = useFloatingChromeKind();
  const capsule = useCapsuleRadius(
    typography.scale.footnote.lineHeight + 2 * CHIP_PADDING_VERTICAL,
  );
  return (
    <ChromeSurface
      kind={kind}
      cornerRadius={capsule.cornerRadius}
      onLayout={capsule.onLayout}
      style={[
        {
          alignSelf: 'flex-start',
          maxWidth: '100%',
          paddingHorizontal: space[3],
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
    </ChromeSurface>
  );
}

export interface OverlayPillProps
  extends Omit<PressableProps, 'style' | 'children' | 'accessibilityRole'> {
  label: string;
  /** Leading glyph; a function gets the colour for the state. */
  icon?: (state: ChromeIconState) => ReactNode;
  style?: StyleProp<ViewStyle>;
}

const PRESSED_SCALE = 0.97;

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
  const kind = useFloatingChromeKind();
  const reduceMotion = useReducedMotion();
  const pressed = useSharedValue(0);
  // The same 44 visual as the photo arrows, in a 48 hit box.
  const { diameter: height } = roundButtonMetrics(RoundButtonSizes.Compact);
  const capsule = useCapsuleRadius(height);
  const inactive = Boolean(disabled);
  const color = inactive ? theme.text.tertiary : theme.text.primary;

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: reduceMotion ? 1 : 1 - pressed.value * (1 - PRESSED_SCALE) }],
  }));

  return (
    <Pressable
      {...rest}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ ...accessibilityState, disabled: inactive }}
      disabled={inactive}
      onPressIn={(e) => {
        pressed.value = withTiming(1, { duration: motion.duration.instant });
        onPressIn?.(e);
      }}
      onPressOut={(e) => {
        pressed.value = withTiming(0, { duration: motion.duration.fast });
        onPressOut?.(e);
      }}
      // Caller style positions the pill; the 48 hit height always wins.
      style={[style, { minHeight: MIN_TOUCH_TARGET, maxWidth: '100%', justifyContent: 'center' }]}
    >
      {({ pressed: isPressed }) => (
        <Animated.View style={[animatedStyle, { maxWidth: '100%' }]}>
          <ChromeSurface
            kind={kind}
            pressed={isPressed}
            cornerRadius={capsule.cornerRadius}
            onLayout={capsule.onLayout}
            style={{
              minHeight: height,
              maxWidth: '100%',
              paddingHorizontal: space[4],
              flexDirection: 'row',
              alignItems: 'center',
              gap: space[2],
            }}
          >
            {icon ? icon({ color }) : null}
            <Text variant="label" compact numberOfLines={1} style={{ flexShrink: 1, color }}>
              {label}
            </Text>
          </ChromeSurface>
        </Animated.View>
      )}
    </Pressable>
  );
}
