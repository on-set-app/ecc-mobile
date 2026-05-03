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

const TINT_LIGHT: Record<NonNullable<GlassSurfaceProps['tintStrength']>, string> = {
  soft: 'rgba(255,255,255,0.48)',
  medium: 'rgba(255,255,255,0.66)',
  strong: 'rgba(255,255,255,0.82)',
};

const TINT_DARK: Record<NonNullable<GlassSurfaceProps['tintStrength']>, string> = {
  soft: 'rgba(22,22,26,0.42)',
  medium: 'rgba(22,22,26,0.62)',
  strong: 'rgba(22,22,26,0.78)',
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

  const SheenGradient = theme.scheme === 'dark'
    ? (['rgba(255,255,255,0.08)', 'rgba(255,255,255,0.00)'] as const)
    : (['rgba(255,255,255,0.55)', 'rgba(255,255,255,0.00)'] as const);

  const GlowGradient = theme.scheme === 'dark'
    ? (['rgba(29,78,216,0.22)', 'rgba(29,78,216,0.00)'] as const)
    : (['rgba(29,78,216,0.14)', 'rgba(29,78,216,0.00)'] as const);

  const innerContent = (
    <View style={{ padding: pad }}>
      {children}
    </View>
  );

  if (Platform.OS === 'android') {
    const fallbackBg = theme.scheme === 'dark' ? 'rgba(22,22,26,0.92)' : 'rgba(255,255,255,0.94)';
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
      <BlurView
        intensity={blurTokens[intensity]}
        tint={theme.scheme === 'dark' ? 'dark' : 'light'}
        style={StyleSheet.absoluteFill}
      />
      <View style={[StyleSheet.absoluteFillObject, { backgroundColor: tint }]} />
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
  const from = theme.scheme === 'dark' ? 'rgba(59,130,246,0.95)' : 'rgba(37,99,235,0.96)';
  const to = theme.scheme === 'dark' ? 'rgba(29,78,216,0.85)' : 'rgba(29,78,216,0.92)';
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
