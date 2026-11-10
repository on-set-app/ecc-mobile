import { View } from 'react-native';
import Svg, { Circle, Ellipse, G, Path, Rect } from 'react-native-svg';

import { useTheme } from '../theme';

// =============================================================================
// RoleSplashArt — talent spotlight / producer clapperboard spot art (ON-SET 2).
// -----------------------------------------------------------------------------
// Flat shapes in theme roles only (ink, paper, chip, one amber fill). No
// gradients, glows or hardcoded colours, so light and dark both hold. Amber
// is a fill only: the lamp, the hinge.
// =============================================================================

export type RoleSplashArtKind = 'talent' | 'producer';

interface Props {
  kind: RoleSplashArtKind;
  size: number;
}

export function RoleSplashArt({ kind, size }: Props) {
  return (
    <View style={{ width: size, height: size }}>
      <Svg width={size} height={size} viewBox="0 0 200 200">
        {kind === 'talent' ? <TalentSpotlight /> : <ProducerClapperboard />}
      </Svg>
    </View>
  );
}

function TalentSpotlight() {
  const theme = useTheme();
  return (
    <G>
      {/* Light pool */}
      <Path d="M 82 28 L 118 28 L 158 172 L 42 172 Z" fill={theme.accentSoft} />
      {/* Stage */}
      <Ellipse cx="100" cy="168" rx="62" ry="10" fill={theme.chip} />
      {/* Figure */}
      <Circle cx="100" cy="92" r="14" fill={theme.text.primary} />
      <Path d="M 78 160 Q 78 124 100 112 Q 122 124 122 160 Z" fill={theme.text.primary} />
      {/* Lamp */}
      <Rect x="84" y="18" width="32" height="10" rx="5" fill={theme.accent} />
    </G>
  );
}

function ProducerClapperboard() {
  const theme = useTheme();
  // Board in ink, marks in the canvas colour — inverts cleanly in dark mode.
  const board = theme.text.primary;
  const mark = theme.bg;
  return (
    <G>
      <Circle cx="100" cy="104" r="88" fill={theme.chip} />

      {/* Body */}
      <Rect x="36" y="76" width="128" height="84" rx="8" ry="8" fill={board} />
      {/* Top flap */}
      <Rect x="36" y="48" width="128" height="26" rx="6" ry="6" fill={board} />
      {/* Hinge — centred so RTL mirroring is a no-op */}
      <Circle cx="100" cy="74" r="4" fill={theme.accent} />

      {/* Flap stripes */}
      {[-48, -24, 0, 24, 48].map((o) => (
        <Path
          key={o}
          d={`M ${90 + o} 48 L ${110 + o} 74`}
          stroke={mark}
          strokeWidth="4"
          strokeLinecap="square"
        />
      ))}

      {/* Scene / take rows */}
      <Rect x="54" y="94" width="44" height="6" rx="2" fill={mark} />
      <Rect x="102" y="94" width="44" height="6" rx="2" fill={mark} />
      <Rect x="54" y="108" width="92" height="4" rx="2" fill={mark} opacity="0.5" />
      <Rect x="54" y="120" width="92" height="4" rx="2" fill={mark} opacity="0.35" />

      {/* Film strip */}
      {Array.from({ length: 7 }).map((_, i) => (
        <Rect key={i} x={46 + i * 17} y="144" width="9" height="10" rx="1.5" fill={mark} />
      ))}
    </G>
  );
}
