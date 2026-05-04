import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import { Platform, StyleSheet, View, type ViewProps, type ViewStyle } from 'react-native';

import { blur as blurTokens, radius, space } from '../tokens';
import { useTheme, type Theme } from '../theme';

type RadiusKey = keyof typeof radius;
type BlurKey = keyof typeof blurTokens;
type Padding = keyof typeof space;

interface GlassSurfaceProps extends ViewProps {
  radiusKey?: RadiusKey;
  intensity?: BlurKey;
  padding?: Padding;
  bordered?: boolean;
  sheen?: boolean;
  tintStrength?: 'soft' | 'medium' | 'strong';
  accentGlow?: boolean;
}

// Warm-cream tints for light mode and warm-ink tints for dark mode — the Liquid
// Glass material picks up the brand's gold-on-cream palette instead of pure
// neutral white/black.
const TINT_LIGHT: Record<NonNullable<GlassSurfaceProps['tintStrength']>, string> = {
  soft: 'rgba(255,248,232,0.42)',
  medium: 'rgba(255,248,232,0.60)',
  strong: 'rgba(255,248,232,0.78)',
};

const TINT_DARK: Record<NonNullable<GlassSurfaceProps['tintStrength']>, string> = {
  soft: 'rgba(40,32,22,0.42)',
  medium: 'rgba(40,32,22,0.60)',
  strong: 'rgba(40,32,22,0.78)',
};

export function GlassSurface({
  radiusKey = 'lg',
  intensity = 'md',
  padding,
  bordered = true,
  sheen = true,
  tintStrength = 'medium',
  accentGlow = false,
  style,
  children,
  ...rest
}: GlassSurfaceProps) {
  const theme = useTheme();
  const r = radius[radiusKey];
  const pad = padding !== undefined ? space[padding] : undefined;

  const containerStyle: ViewStyle = {
    borderRadius: r,
    overflow: 'hidden',
    borderWidth: bordered ? StyleSheet.hairlineWidth : 0,
    borderColor: theme.glassBorder,
  };

  const tint = theme.scheme === 'dark' ? TINT_DARK[tintStrength] : TINT_LIGHT[tintStrength];

  // Top-edge sheen layer — warm cream highlight on light, soft cream on dark.
  const SheenGradient = theme.scheme === 'dark'
    ? (['rgba(255,248,232,0.10)', 'rgba(255,248,232,0.00)'] as const)
    : (['rgba(255,248,232,0.65)', 'rgba(255,248,232,0.00)'] as const);

  // Brand-gold glow accent — picks up on hero surfaces (role splash, CTAs).
  const GlowGradient = theme.scheme === 'dark'
    ? (['rgba(212,165,82,0.24)', 'rgba(212,165,82,0.00)'] as const)
    : (['rgba(184,134,44,0.16)', 'rgba(184,134,44,0.00)'] as const);

  const innerContent = (
    <View style={{ padding: pad }}>
      {children}
    </View>
  );

  if (Platform.OS === 'android') {
    // Android lacks reliable BlurView — fall back to a flat warm-tinted surface.
    const fallbackBg = theme.scheme === 'dark' ? 'rgba(40,32,22,0.92)' : 'rgba(255,248,232,0.94)';
    return (
      <View {...rest} style={[containerStyle, { backgroundColor: fallbackBg }, style]}>
        {sheen ? <SheenLayer colors={SheenGradient} /> : null}
        {accentGlow ? <AccentGlowLayer colors={GlowGradient} /> : null}
        {innerContent}
      </View>
    );
  }

  return (
    <View {...rest} style={[containerStyle, style]}>
      {/* All decorative layers explicitly opt out of pointer capture.
          Without this, the BlurView + tint overlays swallow taps on
          RN-web, so any Pressable wrapped in GlassSurface (role-splash
          cards, GlassAccentFill primary buttons, etc.) appears
          unresponsive to mouse clicks even though native touch works. */}
      <BlurView
        intensity={blurTokens[intensity]}
        tint={theme.scheme === 'dark' ? 'dark' : 'light'}
        style={StyleSheet.absoluteFill}
        pointerEvents="none"
      />
      <View
        pointerEvents="none"
        style={[StyleSheet.absoluteFillObject, { backgroundColor: tint }]}
      />
      {accentGlow ? <AccentGlowLayer colors={GlowGradient} /> : null}
      {sheen ? <SheenLayer colors={SheenGradient} /> : null}
      {innerContent}
    </View>
  );
}

function SheenLayer({ colors }: { colors: readonly [string, string, ...string[]] }) {
  return (
    <LinearGradient
      colors={colors as unknown as [string, string, ...string[]]}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={StyleSheet.absoluteFill}
      pointerEvents="none"
    />
  );
}

function AccentGlowLayer({ colors }: { colors: readonly [string, string, ...string[]] }) {
  return (
    <LinearGradient
      colors={colors as unknown as [string, string, ...string[]]}
      start={{ x: 1, y: 0 }}
      end={{ x: 0, y: 1 }}
      style={StyleSheet.absoluteFill}
      pointerEvents="none"
    />
  );
}

interface GlassAccentFillProps {
  theme: Theme;
}

export function GlassAccentFill({ theme }: GlassAccentFillProps) {
  // Brand gold gradient — saturated luminous gold ↘ deeper brass for depth.
  const from = theme.scheme === 'dark' ? 'rgba(229,184,85,0.95)' : 'rgba(184,134,44,0.96)';
  const to = theme.scheme === 'dark' ? 'rgba(184,134,44,0.85)' : 'rgba(140,98,28,0.92)';
  return (
    <LinearGradient
      colors={[from, to]}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={StyleSheet.absoluteFill}
      pointerEvents="none"
    />
  );
}
