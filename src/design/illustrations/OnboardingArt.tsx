import { View } from 'react-native';
import Animated, {
  interpolate,
  useAnimatedStyle,
  type SharedValue,
} from 'react-native-reanimated';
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

export type OnboardingArtKind = 'spotlight' | 'match' | 'verified';

interface Props {
  kind: OnboardingArtKind;
  progress: SharedValue<number>;
  slideIndex: number;
  size: number;
}

export function OnboardingArt({ kind, progress, slideIndex, size }: Props) {
  const wrapper = useAnimatedStyle(() => {
    const distance = Math.abs(progress.value - slideIndex);
    return {
      transform: [
        { scale: interpolate(distance, [0, 1], [1, 0.88]) },
        { translateY: interpolate(distance, [0, 1], [0, 12]) },
      ],
      opacity: interpolate(distance, [0, 1], [1, 0.15]),
    };
  });

  return (
    <Animated.View style={[{ width: size, height: size }, wrapper]}>
      {kind === 'spotlight' ? <Spotlight size={size} /> : null}
      {kind === 'match' ? <MatchStack size={size} /> : null}
      {kind === 'verified' ? <VerifiedBadge size={size} /> : null}
    </Animated.View>
  );
}

function Spotlight({ size }: { size: number }) {
  const theme = useTheme();
  const accent = theme.accent;
  // Stage = warm brass-tinted floor in light, deeper warm tone in dark.
  const stageColor = theme.scheme === 'dark' ? '#1F1812' : '#F5EBD8';
  // Figure = deep warm ink for both modes (backed by the bright cone).
  const figure = theme.scheme === 'dark' ? '#1A1208' : '#1A1208';
  return (
    <View style={{ width: size, height: size }}>
      <Svg width={size} height={size} viewBox="0 0 300 300">
        <Defs>
          <RadialGradient id="beam" cx="50%" cy="0%" rx="55%" ry="90%">
            <Stop offset="0" stopColor={accent} stopOpacity="0.38" />
            <Stop offset="0.6" stopColor={accent} stopOpacity="0.08" />
            <Stop offset="1" stopColor={accent} stopOpacity="0" />
          </RadialGradient>
          <SvgLinearGradient id="stage" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={stageColor} stopOpacity="1" />
            <Stop offset="1" stopColor={stageColor} stopOpacity="0.4" />
          </SvgLinearGradient>
        </Defs>
        {/* spotlight cone */}
        <Path d="M 80 20 L 220 20 L 280 280 L 20 280 Z" fill="url(#beam)" />
        {/* stage floor */}
        <Ellipse cx="150" cy="260" rx="120" ry="20" fill="url(#stage)" />
        {/* figure silhouette */}
        <G>
          <Circle cx="150" cy="120" r="26" fill={figure} />
          <Path
            d="M 115 160 Q 150 145 185 160 L 188 260 L 170 260 L 162 195 L 138 195 L 130 260 L 112 260 Z"
            fill={figure}
          />
        </G>
        {/* rim light */}
        <Circle cx="150" cy="120" r="28" stroke={accent} strokeWidth="1.2" fill="none" opacity="0.5" />
      </Svg>
    </View>
  );
}

function MatchStack({ size }: { size: number }) {
  const theme = useTheme();
  const accent = theme.accent;
  // Cards = warm cream (light) / warm ink (dark).
  const card = theme.scheme === 'dark' ? '#1E1814' : '#FFFCF6';
  const cardBorder = theme.scheme === 'dark' ? 'rgba(255,248,232,0.08)' : 'rgba(26,18,8,0.08)';
  // Placeholder text/skeleton bars = warm-shifted neutral.
  const text = theme.scheme === 'dark' ? '#3A332B' : '#E8DFCC';
  return (
    <View style={{ width: size, height: size }}>
      <Svg width={size} height={size} viewBox="0 0 300 300">
        <Defs>
          <SvgLinearGradient id="sheen" x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor="#FFFFFF" stopOpacity={theme.scheme === 'dark' ? '0.06' : '0.6'} />
            <Stop offset="1" stopColor="#FFFFFF" stopOpacity="0" />
          </SvgLinearGradient>
        </Defs>

        {/* bottom card */}
        <G transform="rotate(-8 150 180)">
          <Rect x="50" y="110" width="200" height="130" rx="24" fill={card} stroke={cardBorder} />
          <Circle cx="85" cy="150" r="18" fill={text} />
          <Rect x="115" y="140" width="90" height="8" rx="4" fill={text} />
          <Rect x="115" y="156" width="60" height="6" rx="3" fill={text} opacity="0.7" />
          <Rect x="70" y="195" width="160" height="8" rx="4" fill={text} />
          <Rect x="70" y="211" width="110" height="6" rx="3" fill={text} opacity="0.7" />
        </G>

        {/* top card */}
        <G transform="rotate(6 150 150)">
          <Rect x="50" y="70" width="200" height="140" rx="24" fill={card} stroke={cardBorder} />
          <Rect x="50" y="70" width="200" height="140" rx="24" fill="url(#sheen)" />
          <Circle cx="85" cy="110" r="18" fill={accent} opacity="0.25" />
          <Circle cx="85" cy="110" r="12" fill={accent} />
          <Rect x="115" y="100" width="100" height="8" rx="4" fill={theme.text.primary} opacity="0.9" />
          <Rect x="115" y="116" width="70" height="6" rx="3" fill={theme.text.secondary} />
          <Rect x="70" y="155" width="160" height="8" rx="4" fill={accent} opacity="0.7" />
          <Rect x="70" y="171" width="120" height="6" rx="3" fill={text} />
        </G>

        {/* connector dot */}
        <Circle cx="150" cy="46" r="5" fill={accent} />
        <Circle cx="150" cy="46" r="11" fill={accent} opacity="0.15" />
      </Svg>
    </View>
  );
}

function VerifiedBadge({ size }: { size: number }) {
  const theme = useTheme();
  const accent = theme.accent;
  const ringSoft =
    theme.scheme === 'dark' ? 'rgba(255,248,232,0.08)' : 'rgba(26,18,8,0.08)';
  // Shield gradient — saturated brass ↘ verified-emerald, hinting at trust.
  const shieldFrom = accent;
  const shieldTo = theme.verified;
  // Checkmark = deep ink (AA-safe against gold/emerald), not pure white.
  const tickInk = '#1A1208';
  return (
    <View style={{ width: size, height: size }}>
      <Svg width={size} height={size} viewBox="0 0 300 300">
        <Defs>
          <RadialGradient id="glow" cx="50%" cy="50%" rx="50%" ry="50%">
            <Stop offset="0" stopColor={accent} stopOpacity="0.26" />
            <Stop offset="1" stopColor={accent} stopOpacity="0" />
          </RadialGradient>
          <SvgLinearGradient id="shield" x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={shieldFrom} stopOpacity="1" />
            <Stop offset="1" stopColor={shieldTo} stopOpacity="1" />
          </SvgLinearGradient>
        </Defs>

        {/* glow */}
        <Circle cx="150" cy="150" r="140" fill="url(#glow)" />
        {/* outer rings */}
        <Circle cx="150" cy="150" r="115" stroke={ringSoft} strokeWidth="1" fill="none" />
        <Circle cx="150" cy="150" r="85" stroke={ringSoft} strokeWidth="1" fill="none" />

        {/* shield */}
        <Path
          d="M 150 60 L 220 90 L 220 160 Q 220 210 150 240 Q 80 210 80 160 L 80 90 Z"
          fill="url(#shield)"
        />
        {/* checkmark */}
        <Path
          d="M 120 150 L 145 175 L 190 125"
          stroke={tickInk}
          strokeWidth="12"
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />

        {/* orbit dots */}
        <Circle cx="245" cy="108" r="6" fill={accent} />
        <Circle cx="55" cy="192" r="4" fill={accent} opacity="0.6" />
        <Circle cx="220" cy="228" r="3" fill={accent} opacity="0.5" />
      </Svg>
    </View>
  );
}
