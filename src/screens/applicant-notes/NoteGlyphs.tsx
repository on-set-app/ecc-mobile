import Svg, { Path, Rect } from 'react-native-svg';

// =============================================================================
// Drawn glyphs for R-16 (lock = private, trash = delete). Drawn rather than a
// character or an emoji so they match size and weight on every platform, the
// same reason as src/design/icons/glyphs.tsx.
// =============================================================================

interface GlyphProps {
  size?: number;
  color: string;
}

export function LockGlyph({ size = 15, color }: GlyphProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Rect x={5} y={10.5} width={14} height={10} rx={2.2} stroke={color} strokeWidth={2.2} />
      <Path
        d="M8.5 10.5V7.5a3.5 3.5 0 0 1 7 0v3"
        stroke={color}
        strokeWidth={2.2}
        strokeLinecap="round"
      />
    </Svg>
  );
}

export function TrashGlyph({ size = 18, color }: GlyphProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M4.5 6.5h15M9.5 6.5V4.8c0-.7.5-1.3 1.2-1.3h2.6c.7 0 1.2.6 1.2 1.3v1.7M6.5 6.5l.9 12.2c.1 1 .9 1.8 1.9 1.8h5.4c1 0 1.8-.8 1.9-1.8l.9-12.2"
        stroke={color}
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}
