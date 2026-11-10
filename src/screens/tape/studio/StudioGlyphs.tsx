import Svg, { Path, Rect } from 'react-native-svg';

// =============================================================================
// Studio glyphs — stroke icons for the camera chrome (close, flip, sides).
// -----------------------------------------------------------------------------
// The studio keeps its own chrome over the camera frame, so its bar items are
// glyphs on a scrim, not text buttons. Drawn as SVG (no emoji, no unicode
// marks) at 22 pt, the size the pilot uses for glass buttons.
// =============================================================================

const GLYPH_SIZE = 22;
const STROKE = 2;

interface GlyphProps {
  readonly color: string;
  readonly size?: number;
}

export function CloseGlyph({ color, size = GLYPH_SIZE }: GlyphProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d="M6 6l12 12M18 6L6 18" stroke={color} strokeWidth={STROKE} strokeLinecap="round" />
    </Svg>
  );
}

/** Camera with a turn arrow: switch between the front and back camera. */
export function FlipCameraGlyph({ color, size = GLYPH_SIZE }: GlyphProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M4 8.5A1.5 1.5 0 0 1 5.5 7h2l1.5-2h6l1.5 2h2A1.5 1.5 0 0 1 20 8.5v9a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 17.5z"
        stroke={color}
        strokeWidth={STROKE - 0.2}
        strokeLinejoin="round"
      />
      <Path
        d="M9 12.5a3 3 0 0 1 5.3-1.9M15 13.5a3 3 0 0 1-5.3 1.9M14.6 9.2v1.6h-1.6M9.4 16.8v-1.6H11"
        stroke={color}
        strokeWidth={1.6}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

/** A page with lines: show or hide the sides over the frame. */
export function SidesGlyph({ color, size = GLYPH_SIZE }: GlyphProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Rect x={5} y={3.5} width={14} height={17} rx={2} stroke={color} strokeWidth={STROKE - 0.2} />
      <Path d="M8.5 8.5h7M8.5 12h7M8.5 15.5h4" stroke={color} strokeWidth={1.6} strokeLinecap="round" />
    </Svg>
  );
}
