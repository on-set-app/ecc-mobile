import { Image } from 'expo-image';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  useAnimatedProps,
  useSharedValue,
  withTiming,
  Easing,
} from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';

import { motion } from '../tokens';
import { useTheme } from '../theme';
import { Text } from './Text';

// Wrap the SVG Circle so its strokeDashoffset can be driven by Reanimated.
const AnimatedCircle = Animated.createAnimatedComponent(Circle);

// =============================================================================
// Avatar — saturated brass circle with deep-ink initials when no photo,
// rendered headshot when a photoUrl is present. Keeps the brand-gold ring
// look consistent across the app (home, edit, future cards).
// =============================================================================

const DEFAULT_SIZE = 128;

export interface AvatarProps {
  /** Display name. First letters of the first two whitespace-split tokens. */
  readonly name: string;
  /** When set, renders the headshot instead of initials. */
  readonly photoUrl?: string | null;
  /** Diameter of the avatar disc in px. */
  readonly size?: number;
}

export function Avatar({ name, photoUrl, size = DEFAULT_SIZE }: AvatarProps) {
  const theme = useTheme();
  const initials = pickInitials(name);

  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: theme.accent,
        alignItems: 'center',
        justifyContent: 'center',
        // Subtle warm-ink border — frames the gold disc against the bg
        // without competing with the deep-ink initials inside.
        borderWidth: 1,
        borderColor: theme.glassBorder,
        overflow: 'hidden',
      }}
    >
      {photoUrl ? (
        <Image
          source={{ uri: photoUrl }}
          style={{ width: size, height: size }}
          contentFit="cover"
          transition={150}
          cachePolicy="memory-disk"
        />
      ) : (
        <Text variant="display" tone="onAccent" weight="700">
          {initials}
        </Text>
      )}
    </View>
  );
}

// =============================================================================
// CompletenessAvatar — Avatar wrapped in a brass progress arc that fills
// clockwise as profile completeness grows. Track sits in accentSoft (visible
// but quiet); progress arc uses the full brand accent. Starts at 12 o'clock.
// =============================================================================

const RING_PADDING = 8; // px between avatar edge and ring stroke
const RING_STROKE = 4;

export interface CompletenessAvatarProps extends AvatarProps {
  /** 0–100. Anything outside is clamped. */
  readonly completeness: number;
}

export function CompletenessAvatar({
  name,
  photoUrl,
  completeness,
  size = DEFAULT_SIZE,
}: CompletenessAvatarProps) {
  const theme = useTheme();
  const outer = size + (RING_PADDING + RING_STROKE) * 2;
  const cx = outer / 2;
  const cy = outer / 2;
  const r = (outer - RING_STROKE) / 2;
  const circumference = 2 * Math.PI * r;

  // Reanimated drives the strokeDashoffset so the arc fills smoothly as the
  // talent's completeness grows — Apple Watch-style "ring close" feel rather
  // than a snap to the new value when an upload lands.
  const progress = useSharedValue(Math.max(0, Math.min(100, completeness)));
  useEffect(() => {
    progress.value = withTiming(Math.max(0, Math.min(100, completeness)), {
      duration: motion.duration.slow,
      easing: Easing.bezier(...motion.easing.standard),
    });
  }, [completeness, progress]);

  const animatedProps = useAnimatedProps(() => ({
    strokeDashoffset: circumference * (1 - progress.value / 100),
  }));

  return (
    <View
      style={{
        width: outer,
        height: outer,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Svg width={outer} height={outer} style={StyleSheet.absoluteFillObject}>
        <Circle
          cx={cx}
          cy={cy}
          r={r}
          stroke={theme.accentSoft}
          strokeWidth={RING_STROKE}
          fill="none"
        />
        <AnimatedCircle
          cx={cx}
          cy={cy}
          r={r}
          stroke={theme.accent}
          strokeWidth={RING_STROKE}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={`${circumference} ${circumference}`}
          animatedProps={animatedProps}
          transform={`rotate(-90 ${cx} ${cy})`}
        />
      </Svg>
      <Avatar name={name} photoUrl={photoUrl} size={size} />
    </View>
  );
}

export function pickInitials(name: string): string {
  const initials = name
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join('');
  return initials || '·';
}
