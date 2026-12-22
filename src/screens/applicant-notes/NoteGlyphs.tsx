import Svg, { Path, Rect } from 'react-native-svg';

import { useIsRtl } from '@/src/i18n/layout-direction-context';

// =============================================================================
// Drawn glyphs for R-16 (lock = private, trash = delete), and the speech
// bubble R-12's Message row leads with beside the notes row. Drawn rather
// than a character or an emoji so they match size and weight on every
// platform, the same reason as src/design/icons/glyphs.tsx.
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

/** A speech bubble with its tail at the start corner (mirrored in RTL); the lock's weight. */
export function MessageGlyph({ size = 15, color }: GlyphProps) {
  const isRtl = useIsRtl();
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      style={isRtl ? { transform: [{ scaleX: -1 }] } : undefined}
    >
      <Path
        d="M6.5 4.5h11a3 3 0 0 1 3 3v6.5a3 3 0 0 1-3 3h-7l-4.5 3.5v-3.5a3 3 0 0 1-2.5-3V7.5a3 3 0 0 1 3-3z"
        stroke={color}
        strokeWidth={2.2}
        strokeLinejoin="round"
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
