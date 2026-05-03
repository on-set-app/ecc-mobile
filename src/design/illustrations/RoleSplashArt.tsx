import { View } from 'react-native';
import Svg, {
  Circle,
  Defs,
  Ellipse,
  G,
  LinearGradient as SvgLinearGradient,
  Path,
  RadialGradient,
  Rect,
  Stop,
} from 'react-native-svg';

import { useTheme } from '../theme';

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
  const accent = theme.accent;
  // Rim light = warm cream (light) / brand gold (dark) — picks up brass.
  const rim = theme.scheme === 'dark' ? '#FAF7F0' : '#B8862C';
  // Stage = warm gold wash on the floor (cooler than the cone above).
  const stage = theme.scheme === 'dark' ? 'rgba(212,165,82,0.20)' : 'rgba(184,134,44,0.12)';
  // Figure = deep warm ink (matches the brand text color).
  const figure = theme.scheme === 'dark' ? '#1A1208' : '#1A1208';

  return (
    <G>
      <Defs>
        <RadialGradient id="spotGlow" cx="100" cy="60" rx="110" ry="110" fx="100" fy="60">
          <Stop offset="0" stopColor={accent} stopOpacity={theme.scheme === 'dark' ? 0.55 : 0.35} />
          <Stop offset="1" stopColor={accent} stopOpacity="0" />
        </RadialGradient>
        <SvgLinearGradient id="coneGrad" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={accent} stopOpacity="0.35" />
          <Stop offset="1" stopColor={accent} stopOpacity="0" />
        </SvgLinearGradient>
      </Defs>

      {/* Ambient glow */}
      <Circle cx="100" cy="70" r="90" fill="url(#spotGlow)" />

      {/* Spotlight cone — symmetric trapezoid */}
      <Path d="M 82 28 L 118 28 L 150 170 L 50 170 Z" fill="url(#coneGrad)" />

      {/* Stage ellipse */}
      <Ellipse cx="100" cy="168" rx="62" ry="10" fill={stage} />

      {/* Figure silhouette — symmetric */}
      <G>
        {/* Head */}
        <Circle cx="100" cy="92" r="14" fill={figure} />
        {/* Torso */}
        <Path
          d="M 78 160 Q 78 124 100 112 Q 122 124 122 160 Z"
          fill={figure}
        />
        {/* Rim light on shoulders */}
        <Path
          d="M 80 140 Q 80 126 92 118"
          stroke={rim}
          strokeWidth="1.5"
          strokeLinecap="round"
          fill="none"
          opacity="0.55"
        />
        <Path
          d="M 120 140 Q 120 126 108 118"
          stroke={rim}
          strokeWidth="1.5"
          strokeLinecap="round"
          fill="none"
          opacity="0.55"
        />
      </G>

      {/* Top pin light */}
      <Circle cx="100" cy="22" r="4" fill={accent} />
      <Circle cx="100" cy="22" r="8" fill={accent} opacity="0.35" />
    </G>
  );
}

function ProducerClapperboard() {
  const theme = useTheme();
  const accent = theme.accent;
  // Body = deep warm ink (matches text.primary) — symmetric with the brand.
  const dark = theme.scheme === 'dark' ? '#241B11' : '#1A1208';
  // Stripes / face = warm cream (matches cream bg) — high-contrast against ink.
  const light = theme.scheme === 'dark' ? '#FAF7F0' : '#FFFCF6';
  // Film strip = brass-tinted neutral so it reads as "metal", not "concrete".
  const film = theme.scheme === 'dark' ? '#3D3025' : '#2E2418';

  return (
    <G>
      <Defs>
        <RadialGradient id="clapGlow" cx="100" cy="100" rx="110" ry="110" fx="100" fy="100">
          <Stop offset="0" stopColor={accent} stopOpacity={theme.scheme === 'dark' ? 0.30 : 0.18} />
          <Stop offset="1" stopColor={accent} stopOpacity="0" />
        </RadialGradient>
      </Defs>

      {/* Ambient glow */}
      <Circle cx="100" cy="100" r="92" fill="url(#clapGlow)" />

      {/* Clapperboard body */}
      <Rect x="36" y="76" width="128" height="84" rx="8" ry="8" fill={dark} />

      {/* Top flap (closed, symmetric, centered hinge) */}
      <Rect x="36" y="48" width="128" height="26" rx="6" ry="6" fill={dark} />

      {/* Hinge dot — centered so RTL mirroring is a no-op */}
      <Circle cx="100" cy="74" r="3.5" fill={accent} />

      {/* Diagonal stripes on top flap — symmetric pairs */}
      {[-48, -24, 0, 24, 48].map((o) => (
        <Path
          key={o}
          d={`M ${90 + o} 48 L ${110 + o} 74`}
          stroke={light}
          strokeWidth="4"
          strokeLinecap="square"
          opacity="0.9"
        />
      ))}

      {/* Scene / Take text rows — centered */}
      <Rect x="54" y="94" width="44" height="6" rx="2" fill={light} opacity="0.75" />
      <Rect x="102" y="94" width="44" height="6" rx="2" fill={light} opacity="0.75" />
      <Rect x="54" y="108" width="92" height="4" rx="2" fill={light} opacity="0.35" />
      <Rect x="54" y="120" width="92" height="4" rx="2" fill={light} opacity="0.25" />

      {/* Film strip at bottom */}
      <Rect x="36" y="138" width="128" height="22" fill={film} />
      {Array.from({ length: 7 }).map((_, i) => (
        <Rect
          key={i}
          x={46 + i * 17}
          y="144"
          width="9"
          height="10"
          rx="1.5"
          fill={light}
          opacity="0.85"
        />
      ))}
    </G>
  );
}
