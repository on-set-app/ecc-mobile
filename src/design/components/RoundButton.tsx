import type { ReactNode } from 'react';
import { Pressable, View, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { ChromeSurface, useFloatingChromeKind } from '@/components/ui/chrome-material';
import {
  roundButtonMetrics,
  RoundButtonSizes,
  type RoundButtonSize,
} from '../../lib/floating-chrome';
import { mirrorForDirection } from '../../i18n/direction';
import { useLayoutDirection } from '../../i18n/layout-direction-context';
import { motion } from '../tokens';
import { useTheme } from '../theme';

// =============================================================================
// RoundButton — a circular icon button that floats over content: back,
// settings, more and share at the top of a screen (48), and the previous /
// next arrows over a photo (`size="compact"`, a 44 circle in a 48 hit box).
// Floating chrome (DESIGN.md, Materials): Liquid Glass on iOS 26+, the solid
// `surface` twin with the float shadow elsewhere. Never inside a sheet, a
// card or the floating action bar (no glass on glass; the bar draws its own
// round secondaries).
//
// The icon is the child. Pass a function to get the icon colour for the
// current state (ink, tertiary when disabled). `mirrored` flips a
// directional glyph (back, previous, next chevrons) in right-to-left layouts.
// =============================================================================

export interface ChromeIconState {
  /** Icon colour for the control's state. */
  readonly color: string;
}

export interface RoundButtonProps
  extends Omit<PressableProps, 'style' | 'children' | 'accessibilityLabel' | 'accessibilityRole'> {
  /** What the button does, spoken by screen readers. Required: the button has no text. */
  accessibilityLabel: string;
  children: ReactNode | ((state: ChromeIconState) => ReactNode);
  /** `compact` only for the arrows laid over a photo. */
  size?: RoundButtonSize;
  /** Flip the icon in right-to-left layouts (directional chevrons). */
  mirrored?: boolean;
  /** Placement (position, margins). Width and height stay the hit box. */
  style?: StyleProp<ViewStyle>;
}

const PRESSED_SCALE = 0.94;

export function RoundButton({
  accessibilityLabel,
  children,
  size = RoundButtonSizes.Regular,
  mirrored = false,
  disabled,
  style,
  onPressIn,
  onPressOut,
  accessibilityState,
  ...rest
}: RoundButtonProps) {
  const theme = useTheme();
  const kind = useFloatingChromeKind();
  const direction = useLayoutDirection();
  const reduceMotion = useReducedMotion();
  const pressed = useSharedValue(0);
  const { diameter, hitBox } = roundButtonMetrics(size);
  const inactive = Boolean(disabled);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: reduceMotion ? 1 : 1 - pressed.value * (1 - PRESSED_SCALE) }],
  }));

  const iconState: ChromeIconState = {
    color: inactive ? theme.text.tertiary : theme.text.primary,
  };

  return (
    <Pressable
      {...rest}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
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
      // Caller style positions the button; the hit box always wins.
      style={[
        style,
        { width: hitBox, height: hitBox, alignItems: 'center', justifyContent: 'center' },
      ]}
    >
      {({ pressed: isPressed }) => (
        <Animated.View style={animatedStyle}>
          <ChromeSurface
            kind={kind}
            pressed={isPressed}
            cornerRadius={diameter / 2}
            style={{ width: diameter, height: diameter, alignItems: 'center', justifyContent: 'center' }}
          >
            <View style={mirrored ? mirrorForDirection(direction) : undefined}>
              {typeof children === 'function' ? children(iconState) : children}
            </View>
          </ChromeSurface>
        </Animated.View>
      )}
    </Pressable>
  );
}
