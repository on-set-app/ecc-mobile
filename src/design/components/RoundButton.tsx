import type { ReactNode } from 'react';
import { Pressable, View, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import Animated from 'react-native-reanimated';

import { MaterialSurface, useSystemPressResponse } from '@/components/ui/chrome-material';
import {
  roundButtonMetrics,
  RoundButtonSizes,
  type RoundButtonSize,
} from '../../lib/floating-chrome';
import { mirrorForDirection } from '../../i18n/direction';
import { useLayoutDirection } from '../../i18n/layout-direction-context';
import { useTheme } from '../theme';
import { usePressFeedback } from './Ripple';

// =============================================================================
// RoundButton — the round glass button of the screen header (back, settings,
// more, share, filters; a 44 circle in a 48 hit box), and the previous /
// next arrows over a photo (`size="compact"`, 36 in a 48 box). The
// `roundButton` glass tone (DESIGN.md, Materials): the system's regular
// Liquid Glass on iOS 26+, interactive, so the glass itself answers the
// finger; its veil alone inside other glass; the solid twin elsewhere.
// Pressed, where the glass does not answer: the pressed fill, a ripple and a
// slight scale (the last two only with motion allowed).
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
  const direction = useLayoutDirection();
  const { diameter, hitBox } = roundButtonMetrics(size);
  const press = usePressFeedback(diameter / 2, PRESSED_SCALE);
  const inactive = Boolean(disabled);
  // On its own glass the system answers the touch: no ripple, no scale.
  const systemPress = useSystemPressResponse('roundButton');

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
        if (!systemPress) press.onPressIn(e);
        onPressIn?.(e);
      }}
      onPressOut={(e) => {
        press.onPressOut();
        onPressOut?.(e);
      }}
      // Caller style positions the button; the hit box always wins.
      style={[
        style,
        { width: hitBox, height: hitBox, alignItems: 'center', justifyContent: 'center' },
      ]}
    >
      {({ pressed: isPressed }) => (
        <Animated.View style={press.style}>
          <MaterialSurface
            tone="roundButton"
            pressed={isPressed}
            interactive
            shadow="float"
            cornerRadius={diameter / 2}
            style={{ width: diameter, height: diameter, alignItems: 'center', justifyContent: 'center' }}
          >
            <View style={mirrored ? mirrorForDirection(direction) : undefined}>
              {typeof children === 'function' ? children(iconState) : children}
            </View>
            {systemPress ? null : press.layer}
          </MaterialSurface>
        </Animated.View>
      )}
    </Pressable>
  );
}
