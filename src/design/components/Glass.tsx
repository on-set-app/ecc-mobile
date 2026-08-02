import { StyleSheet, View, type ViewProps, type ViewStyle } from 'react-native';

import { blur as blurTokens, radius, space } from '../tokens';
import { useTheme, type Theme } from '../theme';

type RadiusKey = keyof typeof radius;
type BlurKey = keyof typeof blurTokens;
type Padding = keyof typeof space;

// =============================================================================
// DEPRECATED — Liquid Glass primitives, neutralized for ON-SET.
// -----------------------------------------------------------------------------
// ON-SET is flat: no blur, no translucency, no gradients. These components
// keep their exported names + props so the 40+ existing call sites continue
// to compile, but they now render opaque ON-SET surfaces. New code should
// use `Surface` (elevated/outlined) or plain themed Views instead.
// =============================================================================

interface GlassSurfaceProps extends ViewProps {
  radiusKey?: RadiusKey;
  /** @deprecated Blur is gone in ON-SET — accepted for compatibility, ignored. */
  intensity?: BlurKey;
  padding?: Padding;
  bordered?: boolean;
  /** @deprecated Ignored — ON-SET surfaces have no sheen gradient. */
  sheen?: boolean;
  /** @deprecated Ignored — ON-SET surfaces are opaque `theme.surface`. */
  tintStrength?: 'soft' | 'medium' | 'strong';
  /** @deprecated Ignored — ON-SET has no glow layers. */
  accentGlow?: boolean;
}

/**
 * @deprecated ON-SET is flat — this now renders an opaque `theme.surface`
 * container (outlined with 1px `theme.border` when `bordered`). Prefer
 * `Surface` with `variant="elevated" | "outlined"` for new code.
 */
export function GlassSurface({
  radiusKey = 'lg',
  intensity: _intensity = 'md',
  padding,
  bordered = true,
  sheen: _sheen = true,
  tintStrength: _tintStrength = 'medium',
  accentGlow: _accentGlow = false,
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
    backgroundColor: theme.surface,
    borderWidth: bordered ? 1 : 0,
    borderColor: theme.border,
  };

  return (
    <View {...rest} style={[containerStyle, style]}>
      <View style={{ padding: pad }}>{children}</View>
    </View>
  );
}

interface GlassAccentFillProps {
  theme: Theme;
}

/**
 * @deprecated ON-SET is flat — this now renders a solid `theme.accent` fill
 * (no gradient). Prefer `backgroundColor: theme.accent` directly.
 */
export function GlassAccentFill({ theme }: GlassAccentFillProps) {
  return (
    <View
      pointerEvents="none"
      style={[StyleSheet.absoluteFillObject, { backgroundColor: theme.accent }]}
    />
  );
}
