import Svg, { Circle } from 'react-native-svg';

// Horizontal "more" glyph (three dots) for overflow menus — a drawn icon,
// not the "⋯" character, which renders at a different size and weight in
// every font (QA 2026-11-02: emoji/characters used as icons).
export function MoreIcon({ size = 20, color }: { size?: number; color: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Circle cx={5} cy={12} r={2} fill={color} />
      <Circle cx={12} cy={12} r={2} fill={color} />
      <Circle cx={19} cy={12} r={2} fill={color} />
    </Svg>
  );
}
