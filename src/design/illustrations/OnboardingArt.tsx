import Animated, {
  interpolate,
  useAnimatedStyle,
  type SharedValue,
} from 'react-native-reanimated';
import Svg, { Circle, Ellipse, G, Path, Rect } from 'react-native-svg';

import { useTheme } from '../theme';

// =============================================================================
// OnboardingArt — the three welcome-carousel spot illustrations (ON-SET 2).
// -----------------------------------------------------------------------------
// Flat shapes in theme roles only, so they follow light/dark: ink figures,
// paper/surface cards, chip neutrals and the one Slate Amber accent. Amber is
// only ever a FILL here (never a stroke or text), and there are no gradients
// or glows (DESIGN.md bans decorative gradients).
// =============================================================================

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
      transform: [{ scale: interpolate(distance, [0, 1], [1, 0.92]) }],
      opacity: interpolate(distance, [0, 1], [1, 0.15]),
    };
  });

  return (
    <Animated.View
      style={[{ width: size, height: size }, wrapper]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Svg width={size} height={size} viewBox="0 0 300 300">
        {kind === 'spotlight' ? <Spotlight /> : null}
        {kind === 'match' ? <MatchStack /> : null}
        {kind === 'verified' ? <VerifiedBadge /> : null}
      </Svg>
    </Animated.View>
  );
}

/** A figure standing in a soft amber pool of light. */
function Spotlight() {
  const theme = useTheme();
  return (
    <G>
      {/* light pool + cone: amber soft fill */}
      <Path d="M 110 30 L 190 30 L 270 270 L 30 270 Z" fill={theme.accentSoft} />
      {/* lamp */}
      <Rect x="122" y="18" width="56" height="16" rx="8" fill={theme.accent} />
      {/* stage floor */}
      <Ellipse cx="150" cy="262" rx="120" ry="18" fill={theme.chip} />
      {/* figure */}
      <Circle cx="150" cy="122" r="26" fill={theme.text.primary} />
      <Path
        d="M 115 160 Q 150 145 185 160 L 188 258 L 170 258 L 162 195 L 138 195 L 130 258 L 112 258 Z"
        fill={theme.text.primary}
      />
    </G>
  );
}

/** Two comp cards, the front one marked with the accent. */
function MatchStack() {
  const theme = useTheme();
  return (
    <G>
      {/* back card */}
      <G transform="rotate(-8 150 180)">
        <Rect x="50" y="110" width="200" height="130" rx="24" fill={theme.chip} />
        <Circle cx="85" cy="150" r="18" fill={theme.surface} />
        <Rect x="115" y="140" width="90" height="8" rx="4" fill={theme.surface} />
        <Rect x="115" y="156" width="60" height="6" rx="3" fill={theme.surface} />
        <Rect x="70" y="195" width="160" height="8" rx="4" fill={theme.surface} />
      </G>
      {/* front card */}
      <G transform="rotate(6 150 150)">
        <Rect
          x="50"
          y="70"
          width="200"
          height="140"
          rx="24"
          fill={theme.surface}
          stroke={theme.border}
          strokeWidth="2"
        />
        <Circle cx="85" cy="110" r="18" fill={theme.accent} />
        <Rect x="115" y="100" width="100" height="8" rx="4" fill={theme.text.primary} />
        <Rect x="115" y="116" width="70" height="6" rx="3" fill={theme.text.secondary} />
        <Rect x="70" y="155" width="160" height="8" rx="4" fill={theme.accent} />
        <Rect x="70" y="171" width="120" height="6" rx="3" fill={theme.chip} />
      </G>
    </G>
  );
}

/** A shield with a check: amber fill, ink tick (ink on amber, never white). */
function VerifiedBadge() {
  const theme = useTheme();
  return (
    <G>
      <Circle cx="150" cy="150" r="125" fill={theme.accentSoft} />
      <Circle cx="150" cy="150" r="95" fill="none" stroke={theme.border} strokeWidth="2" />
      <Path
        d="M 150 60 L 220 90 L 220 160 Q 220 210 150 240 Q 80 210 80 160 L 80 90 Z"
        fill={theme.accent}
      />
      <Path
        d="M 120 150 L 145 175 L 190 125"
        stroke={theme.accentContrast}
        strokeWidth="12"
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
    </G>
  );
}
