import Svg, { Path, Rect } from 'react-native-svg';

/**
 * Video-camera mark for self-tape asks ("Request self-tape" CTA, the chat
 * quick-bar chip). Stroke-only so it reads at 16–18pt on a soft fill.
 */
export function TapeCameraGlyph({ color, size = 18 }: { color: string; size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Rect
        x={2.5}
        y={6}
        width={13}
        height={12}
        rx={2.5}
        stroke={color}
        strokeWidth={1.8}
      />
      <Path
        d="M15.5 10.5 21 7.5v9l-5.5-3"
        stroke={color}
        strokeWidth={1.8}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}
