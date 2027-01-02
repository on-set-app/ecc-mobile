import Svg, { Path } from 'react-native-svg';

// =============================================================================
// Drawn glyphs for client links (arrows = reorder).
// Drawn rather than characters or emoji so size and weight match on every
// platform, like src/design/icons/glyphs.tsx. The lock is R-16's LockGlyph.
// =============================================================================

interface GlyphProps {
  size?: number;
  color: string;
}

export function ArrowGlyph({
  size = 16,
  color,
  direction,
}: GlyphProps & { direction: 'up' | 'down' }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d={direction === 'up' ? 'M6 15l6-6 6 6' : 'M6 9l6 6 6-6'}
        stroke={color}
        strokeWidth={2.2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}
