import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';

import { color, MIN_TOUCH_TARGET } from '@/src/design/tokens';

// =============================================================================
// MediaChromeButton — a round glyph button floating over full-screen media
// (close, mute). A 48 hit box around a 36 scrim disc: the touch target is
// the box itself, never hitSlop (react-native-web ignores it).
// =============================================================================

/** Visual disc inside the 48 touch box. */
export const MEDIA_CHROME_DISC = 36;

interface Props {
  readonly onPress: () => void;
  readonly accessibilityLabel: string;
  readonly children: ReactNode;
}

export function MediaChromeButton({ onPress, accessibilityLabel, children }: Props) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      style={({ pressed }) => ({
        width: MIN_TOUCH_TARGET,
        height: MIN_TOUCH_TARGET,
        alignItems: 'center',
        justifyContent: 'center',
        opacity: pressed ? 0.7 : 1,
      })}
    >
      <View
        style={{
          width: MEDIA_CHROME_DISC,
          height: MEDIA_CHROME_DISC,
          borderRadius: MEDIA_CHROME_DISC / 2,
          backgroundColor: color.scrim.overlay,
          borderWidth: 1,
          borderColor: color.onMedia.faint,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {children}
      </View>
    </Pressable>
  );
}
