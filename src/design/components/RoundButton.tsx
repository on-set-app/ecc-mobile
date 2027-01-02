import type { ReactNode } from 'react';
import { Pressable, View, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import Animated from 'react-native-reanimated';

import { MaterialSurface, useSystemPressResponse } from '@/components/ui/chrome-material';
import { roundButtonMetrics, RoundButtonSizes } from '../../lib/floating-chrome';
import { mirrorForDirection } from '../../i18n/direction';
import { useLayoutDirection } from '../../i18n/layout-direction-context';
import { useTheme } from '../theme';
import { usePressFeedback } from './Ripple';

// =============================================================================
// RoundButton — the round glass button: in the page (the dock's save and
// share) and the previous / next arrows over a photo. A 44 circle in a 48
// hit box, the size of the navigation bar's own glass buttons. The
// `roundButton` glass tone (DESIGN.md, Materials): the system's regular
// Liquid Glass on iOS 26+, interactive, so the glass itself answers the
// finger; its veil alone inside other glass; the solid twin elsewhere.
// Pressed, where the glass does not answer: the pressed fill, a ripple and a
// slight scale (the last two only with motion allowed).
//
// `tinted` is a sheet's close button (SheetCloseButton): no glass of its
// own, the sheet's one warm tint (`sheetTint`) laid flat on the sheet's glass
// or on a modal page, with no rim and no lift (DESIGN.md, Sheets).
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
  /** Flip the icon in right-to-left layouts (directional chevrons). */
  mirrored?: boolean;
  /** A sheet's close button: the flat warm tint, no glass of its own. */
  tinted?: boolean;
  /** Placement (position, margins). Width and height stay the hit box. */
  style?: StyleProp<ViewStyle>;
}

const PRESSED_SCALE = 0.94;
export function RoundButton({
  accessibilityLabel,
  children,
  mirrored = false,
  tinted = false,
  disabled,
  style,
  onPressIn,
  onPressOut,
  accessibilityState,
  ...rest
}: RoundButtonProps) {
  const theme = useTheme();
  const direction = useLayoutDirection();
  const { diameter, hitBox } = roundButtonMetrics(RoundButtonSizes.Regular);
  const press = usePressFeedback(diameter / 2, PRESSED_SCALE);
  const inactive = Boolean(disabled);
  // On its own glass the system answers the touch: no ripple, no scale.
  const systemPress = useSystemPressResponse('roundButton', !tinted);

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
            tinted={tinted}
            ownGlass={!tinted}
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
