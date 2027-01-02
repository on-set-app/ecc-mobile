import type { ReactNode } from 'react';
import { Pressable, View, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import Animated from 'react-native-reanimated';

import { MaterialSurface, useSystemPressResponse } from '@/components/ui/chrome-material';
import { roundButtonMetrics, RoundButtonSizes } from '../../lib/floating-chrome';
import { usePressFeedback } from './Ripple';

// =============================================================================
// MediaRoundButton — the round glass control over full-screen media (the
// photo and video viewers: close, mute). The same shape and size as the
// navigation bar's glass buttons and RoundButton (a 44 circle in a 48 hit
// box), in the `mediaPill` glass tone (DESIGN.md, Materials): dark glass in
// both themes with the white `onMedia` glyph, its smoked veil holding the
// glyph over any frame, black or white. The system's regular Liquid Glass
// on iOS 26+, interactive, so the glass answers the finger; the solid twin
// on Android, older iOS and with Reduce Transparency.
//
// MediaDisc is the same glass without a touch of its own: the large play or
// replay mark in the middle of a video, whose touch is the frame's.
// =============================================================================

const PRESSED_SCALE = 0.94;
/** The play / replay mark in the middle of a video. */
export const MEDIA_DISC_SIZE = 72;

export interface MediaRoundButtonProps
  extends Omit<PressableProps, 'style' | 'children' | 'accessibilityLabel' | 'accessibilityRole'> {
  /** What the button does, spoken. Required: the button has no text. */
  accessibilityLabel: string;
  /** The glyph, drawn in the white media ink. */
  children: ReactNode;
  /** Placement (position, margins). Width and height stay the hit box. */
  style?: StyleProp<ViewStyle>;
}

export function MediaRoundButton({
  accessibilityLabel,
  children,
  disabled,
  style,
  onPressIn,
  onPressOut,
  accessibilityState,
  ...rest
}: MediaRoundButtonProps) {
  const { diameter, hitBox } = roundButtonMetrics(RoundButtonSizes.Regular);
  const press = usePressFeedback(diameter / 2, PRESSED_SCALE);
  const inactive = Boolean(disabled);
  // On its own glass the system answers the touch: no ripple, no scale.
  const systemPress = useSystemPressResponse('mediaPill');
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
      style={[style, { width: hitBox, height: hitBox, alignItems: 'center', justifyContent: 'center' }]}
    >
      {({ pressed }) => (
        <Animated.View style={press.style}>
          <MaterialSurface
            tone="mediaPill"
            pressed={pressed}
            interactive
            cornerRadius={diameter / 2}
            style={{ width: diameter, height: diameter, alignItems: 'center', justifyContent: 'center' }}
          >
            {children}
            {systemPress ? null : press.layer}
          </MaterialSurface>
        </Animated.View>
      )}
    </Pressable>
  );
}

/** The play / replay mark in the middle of a video: the media glass, no touch of its own. */
export function MediaDisc({ children }: { children: ReactNode }) {
  return (
    <View pointerEvents="none">
      <MaterialSurface
        tone="mediaPill"
        cornerRadius={MEDIA_DISC_SIZE / 2}
        style={{ width: MEDIA_DISC_SIZE, height: MEDIA_DISC_SIZE, alignItems: 'center', justifyContent: 'center' }}
      >
        {children}
      </MaterialSurface>
    </View>
  );
}
