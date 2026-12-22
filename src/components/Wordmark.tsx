import { Text } from 'react-native';

import { WELCOME_MEDIA } from '@/src/design/intro-scrim';
import { color, latinFontFamily } from '@/src/design/tokens';

// -----------------------------------------------------------------------------
// Wordmark — "ON-SET." in white with an amber full stop, on a photo (Welcome).
// Always left to right, in Inter, in both languages: it is a logo, so screen
// readers hear it once as "ON-SET".
// -----------------------------------------------------------------------------

const SIZE = 27;
const LINE = 33;
const TRACKING = -1.6;
/** A logo grows a little with Dynamic Type, never enough to crowd Skip. */
const MAX_SCALE = 1.3;

export function Wordmark() {
  return (
    <Text
      accessibilityLabel="ON-SET"
      maxFontSizeMultiplier={MAX_SCALE}
      style={{
        fontFamily: latinFontFamily('700'),
        fontSize: SIZE,
        lineHeight: LINE,
        letterSpacing: TRACKING,
        color: color.onMedia.primary,
        writingDirection: 'ltr',
        textShadowColor: 'rgba(0, 0, 0, 0.33)',
        textShadowOffset: { width: 0, height: 2 },
        textShadowRadius: 16,
      }}
    >
      ON-SET<Text style={{ color: WELCOME_MEDIA.wordmarkStop }}>.</Text>
    </Text>
  );
}
