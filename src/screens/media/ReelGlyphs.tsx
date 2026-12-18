import Svg, { Path } from 'react-native-svg';

import { useLayoutDirection } from '@/src/i18n/layout-direction-context';
import { mirrorForDirection } from '@/src/i18n/direction';
import { color } from '@/src/design/tokens';

// =============================================================================
// Glyphs drawn over media (always white on a dark scrim, in every theme).
// -----------------------------------------------------------------------------
// Playback marks (play, pause, replay) are not mirrored in Arabic: they
// describe the playback direction, not the reading direction. The speaker is
// mirrored, as SF Symbols does, so it faces into the reading direction.
// =============================================================================

const STROKE = color.onMedia.primary;

interface GlyphProps {
  readonly size: number;
}

export function CloseGlyph({ size }: GlyphProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M6 6 L18 18 M18 6 L6 18"
        stroke={STROKE}
        strokeWidth={2.2}
        strokeLinecap="round"
      />
    </Svg>
  );
}

export function PlayMark({ size }: GlyphProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d="M8 5.5 L18.5 12 L8 18.5 Z" fill={STROKE} />
    </Svg>
  );
}

export function PauseMark({ size }: GlyphProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z" fill={STROKE} />
    </Svg>
  );
}

export function ReplayMark({ size }: GlyphProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M5 12a7 7 0 1 0 2.05-4.95"
        stroke={STROKE}
        strokeWidth={2.2}
        strokeLinecap="round"
      />
      <Path d="M4 4.5v4.5h4.5" stroke={STROKE} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

export function SpeakerMark({ size, muted }: GlyphProps & { readonly muted: boolean }) {
  const mirror = mirrorForDirection(useLayoutDirection());
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" style={mirror}>
      <Path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" fill={STROKE} />
      {muted ? (
        <Path
          d="M15.5 9.5l5 5M20.5 9.5l-5 5"
          stroke={STROKE}
          strokeWidth={2}
          strokeLinecap="round"
        />
      ) : (
        <Path
          d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"
          stroke={STROKE}
          strokeWidth={2}
          strokeLinecap="round"
        />
      )}
    </Svg>
  );
}
