import Svg, { Circle, Path } from 'react-native-svg';

// =============================================================================
// Small drawn glyphs that replace text characters used as icons ("✓", "+",
// "✎"). Characters render at a different size and weight in every font and
// on every platform; these do not (QA 2026-11-02).
// =============================================================================

interface GlyphProps {
  size?: number;
  color: string;
}

export function CheckGlyph({ size = 14, color }: GlyphProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d="M4.5 12.5l5 5 10-11" stroke={color} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

export function PlusGlyph({ size = 14, color }: GlyphProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d="M12 5v14M5 12h14" stroke={color} strokeWidth={2.6} strokeLinecap="round" />
    </Svg>
  );
}

export function PencilGlyph({ size = 14, color }: GlyphProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M4 20l4.5-1 10-10a2.1 2.1 0 0 0-3-3l-10 10L4 20z"
        stroke={color}
        strokeWidth={2.2}
        strokeLinejoin="round"
      />
    </Svg>
  );
}

/** A camera body and lens — marks a picture as tappable to replace. */
export function CameraGlyph({ size = 14, color }: GlyphProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M4 8.5A1.5 1.5 0 0 1 5.5 7h2.2l1.5-2h5.6l1.5 2h2.2A1.5 1.5 0 0 1 20 8.5v9a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 17.5v-9z"
        stroke={color}
        strokeWidth={2.2}
        strokeLinejoin="round"
      />
      <Circle cx={12} cy={13} r={3.2} stroke={color} strokeWidth={2.2} />
    </Svg>
  );
}

/** A circled "!" — marks an error beside its words (never colour alone). */
export function AlertGlyph({ size = 14, color }: GlyphProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Circle cx={12} cy={12} r={9.5} stroke={color} strokeWidth={2.2} />
      <Path d="M12 7.5v5.5" stroke={color} strokeWidth={2.4} strokeLinecap="round" />
      <Circle cx={12} cy={16.6} r={1.4} fill={color} />
    </Svg>
  );
}

/**
 * The back chevron for a round back button. Points to the leading edge in a
 * left-to-right layout; the button mirrors it in right-to-left.
 */
export function BackChevronGlyph({ size = 22, color }: GlyphProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d="M15 18l-6-6 6-6" stroke={color} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

/** A bookmark: filled when saved, outlined when not (never colour alone). */
export function BookmarkGlyph({ size = 22, color, filled = false }: GlyphProps & { filled?: boolean }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M6 3h12a1 1 0 0 1 1 1v16.2a.8.8 0 0 1-1.24.67L12 17.4l-5.76 3.47A.8.8 0 0 1 5 20.2V4a1 1 0 0 1 1-1Z"
        fill={filled ? color : 'none'}
        stroke={color}
        strokeWidth={1.8}
        strokeLinejoin="round"
      />
    </Svg>
  );
}
