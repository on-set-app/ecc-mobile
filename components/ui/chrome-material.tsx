import { GlassView, isGlassEffectAPIAvailable, isLiquidGlassAvailable } from 'expo-glass-effect';
import { LinearGradient } from 'expo-linear-gradient';
import { createContext, use, useCallback, useState, type ReactNode } from 'react';
import {
  Platform,
  StyleSheet,
  View,
  type LayoutChangeEvent,
  type StyleProp,
  type ViewProps,
  type ViewStyle,
} from 'react-native';

import { useAccessibilitySettings } from '@/hooks/use-accessibility-settings';
import { useIsRtl } from '@/src/i18n/layout-direction-context';
import { useTheme, type Theme } from '@/src/design/theme';
import {
  color,
  isMediaGlassTone,
  shadows,
  size,
  type GlassTone,
  type ShadowName,
} from '@/src/design/tokens';
import {
  glassAllowed,
  materialKind,
  MaterialKinds,
  putsChildrenOnGlass,
  type MaterialKind,
  type MaterialSettings,
  veilMidpoint,
} from '@/src/lib/material';

// =============================================================================
// Material — the one place the app draws glass (DESIGN.md, Materials).
//   iOS 26+, transparency allowed   Liquid Glass (expo-glass-effect) under the
//                                   tone's veil
//   inside another glass surface    the veil alone (never glass on glass)
//   everything else                 the solid twin: the tone's opaque fill,
//                                   its rim and its shadow
// The decision is src/lib/material.ts (tested); this reads the live settings
// and draws it. Every glass surface in the app is a MaterialSurface with a
// tone from the tokens (`color.glass`); src/design/glass-usage.test.ts holds
// that rule. Parts repeated per row pass `ownGlass={false}` and never mount a
// glass view. The accessibility settings come from the root provider
// (hooks/use-accessibility-settings.tsx), read once for the whole app.
//
// Text never leans on the glass: the veil under it is opaque enough to keep
// AA over a black or a white backdrop with glass set to clear (iOS 27;
// scripts/check-contrast.ts). Pressed swaps the veil for the opaque
// `pressedFill`, a cue that needs no motion.
//
// The media tones (a panel or a button on a photo, Welcome) do not follow the
// theme: their glass is drawn dark, their pressed fill is their own solid
// twin and their Increase Contrast rim is light, in both themes.
//
// AccentSurface is the amber primary's gradient fill. It is not glass, but it
// has a twin too: under Increase Contrast it is the flat `accent` with a
// control outline.
// =============================================================================

let glassAvailable: boolean | undefined;

/**
 * Both checks: the app runs the Liquid Glass design, and UIGlassEffect exists
 * (some iOS 26 betas lack it and crash). A binary without the native module
 * answers false instead of throwing.
 */
function canRenderGlass(): boolean {
  if (glassAvailable === undefined) {
    try {
      glassAvailable = isLiquidGlassAvailable() && isGlassEffectAPIAvailable();
    } catch {
      glassAvailable = false;
    }
  }
  return glassAvailable;
}

/** Whether the surface being drawn sits inside a surface drawn on glass. */
const InsideGlassContext = createContext(false);

/**
 * The live inputs of every material decision. The accessibility settings
 * come from the root provider (read once for the whole app), not from a
 * subscription per surface.
 */
export function useMaterialSettings(): MaterialSettings {
  const { reduceTransparency, increaseContrast } = useAccessibilitySettings();
  return {
    platform: Platform.OS,
    glassAvailable: Platform.OS === 'ios' && canRenderGlass(),
    reduceTransparency,
    increaseContrast,
  };
}

/** Whether glass is drawn at all here and now (a label that names it says so only then). */
export function useGlassAllowed(): boolean {
  return glassAllowed(useMaterialSettings());
}

/** Glass, veil or solid for a surface drawn here, live. */
export function useMaterialKind(ownsGlass = true): MaterialKind {
  return materialKind(useMaterialSettings(), use(InsideGlassContext), ownsGlass);
}

/** React Native shadow props for a named shadow, in the theme's colour. */
export function shadowStyle(theme: Theme, name: ShadowName): ViewStyle {
  const spec = shadows[name];
  return {
    shadowColor: theme.shadow[spec.color],
    shadowOpacity: 1,
    shadowRadius: spec.radius,
    shadowOffset: spec.offset,
    elevation: spec.elevation,
  };
}

/**
 * A capsule's corner radius: half its laid-out height, so the ends stay true
 * semicircles when Dynamic Type or Arabic marks make it taller. Glass draws
 * its edge from this radius, so a clamped 999 is not an option.
 */
export function useCapsuleRadius(initialHeight: number) {
  const [height, setHeight] = useState(initialHeight);
  const onLayout = useCallback((e: LayoutChangeEvent) => {
    setHeight(Math.round(e.nativeEvent.layout.height));
  }, []);
  return { cornerRadius: height / 2, onLayout };
}

function gradientEnds(rtl: boolean) {
  // From the top-start corner to the bottom-end one, in either direction.
  return rtl
    ? { start: { x: 1, y: 0 }, end: { x: 0, y: 1 } }
    : { start: { x: 0, y: 0 }, end: { x: 1, y: 1 } };
}

export interface MaterialSurfaceProps extends Omit<ViewProps, 'style' | 'children'> {
  tone: GlassTone;
  cornerRadius: number;
  /** Pressed: the opaque pressed fill, in every material. */
  pressed?: boolean;
  /** Selected fill for the solid twin and the veil (a segment thumb). Overrides the tone. */
  fill?: string;
  /** The solid twin's lift. Glass casts its own. */
  shadow?: ShadowName;
  /** Draw no rim (a surface laid flush inside another). */
  rimless?: boolean;
  /**
   * `top`: round the top corners only (a sheet rising from the bottom edge).
   * `bottom` / `none`: the last and middle cells of a group drawn one row at
   * a time (ListGroupCell).
   */
  corners?: 'all' | 'top' | 'bottom' | 'none';
  /**
   * Edges with no rim, where the surface continues into the next cell of a
   * group drawn one row at a time.
   */
  openEdges?: { top?: boolean; bottom?: boolean };
  /**
   * Draw the veil as one flat colour (its midpoint) instead of the diagonal
   * gradient: for a card drawn one row at a time, where a gradient per row
   * would stripe the card at every separator.
   */
  flatVeil?: boolean;
  /**
   * Whether this surface may mount its own glass view. Parts repeated per
   * row (cards, tiles, list groups, chips, tags) pass false and draw the
   * veil alone where glass is allowed (src/lib/material.ts).
   */
  ownGlass?: boolean;
  style?: StyleProp<ViewStyle>;
  children?: ReactNode;
}

/**
 * The width of a surface's rim: a hairline, or the full-point control
 * outline under Increase Contrast. An inner view that clips to the surface's
 * corners uses `cornerRadius - useRimWidth()`, so it meets the rim exactly.
 */
export function useRimWidth(): number {
  return useAccessibilitySettings().increaseContrast ? size.outlineStrong : StyleSheet.hairlineWidth;
}

/**
 * The rim of a surface lifted off the canvas (not on glass). A card keeps
 * its own edge, white in light, as the design draws it: the white fill and
 * the faint lift set it off the canvas, and a grey hairline round every card
 * reads as a grey frame. The control, bar and sheet tones, whose light edge
 * would vanish where they meet the canvas, take the `border` hairline.
 */
function restingEdge(theme: Theme, tone: GlassTone): string {
  return tone === 'control' || tone === 'bar' || tone === 'sheet' ? theme.border : theme.glass[tone].edge;
}

/**
 * A glass surface in its material. Children sit on top and know they are on
 * glass, so a surface inside it draws only its veil.
 */
export function MaterialSurface({
  tone,
  cornerRadius,
  pressed = false,
  fill,
  shadow,
  rimless = false,
  corners = 'all',
  openEdges,
  flatVeil = false,
  ownGlass = true,
  style,
  children,
  ...rest
}: MaterialSurfaceProps) {
  const theme = useTheme();
  const kind = useMaterialKind(ownGlass);
  const onGlass = use(InsideGlassContext);
  const { increaseContrast } = useAccessibilitySettings();
  const rimWidth = useRimWidth();
  const rtl = useIsRtl();
  const spec = theme.glass[tone];
  const onMedia = isMediaGlassTone(tone);
  const solid = kind === MaterialKinds.Solid;
  const shape: ViewStyle =
    corners === 'top'
      ? { borderTopStartRadius: cornerRadius, borderTopEndRadius: cornerRadius, borderCurve: 'continuous' }
      : corners === 'bottom'
        ? { borderBottomStartRadius: cornerRadius, borderBottomEndRadius: cornerRadius, borderCurve: 'continuous' }
        : corners === 'none'
          ? {}
          : { borderRadius: cornerRadius, borderCurve: 'continuous' };
  // Lifted off the canvas: anything not drawn on glass (the solid twin, or a
  // veil with no glass under it) carries the tone's shadow and a resting rim,
  // so a veiled card is as defined as its solid twin. Glass casts its own.
  const lifted = kind !== MaterialKinds.Glass && !onGlass;
  // Under Increase Contrast every rim is the control outline, a full point.
  // On glass the rim is the tone's light edge; lifted, it is the resting edge.
  const rim: ViewStyle = rimless
    ? {}
    : {
        borderWidth: rimWidth,
        borderColor: increaseContrast
          ? onMedia
            ? color.onMedia.secondary
            : theme.borderControl
          : lifted
            ? restingEdge(theme, tone)
            : spec.edge,
        ...(openEdges?.top ? { borderTopWidth: 0 } : null),
        ...(openEdges?.bottom ? { borderBottomWidth: 0 } : null),
      };
  // An opaque fill for the solid twin, a pressed surface or a selected one.
  const pressedFill = onMedia ? spec.solid : theme.pressedFill;
  const flatFill = pressed ? pressedFill : (fill ?? (solid ? spec.solid : undefined));
  const ends = gradientEnds(rtl);

  // ONE tree in every material, with a null where a layer is not drawn: a
  // settings change (Reduce Transparency on, an open sheet) swaps layers
  // without remounting the children, so a focused field keeps its text.
  return (
    <View
      {...rest}
      style={[
        shape,
        rim,
        solid ? { backgroundColor: flatFill } : null,
        lifted && shadow ? shadowStyle(theme, shadow) : null,
        style,
      ]}
    >
      {kind === MaterialKinds.Glass ? (
        // Glass is never clipped: it draws its edge highlight from its own
        // corner radius. Its scheme follows the app's theme, not only the OS
        // (dark for a media tone, on a photo).
        <GlassView
          pointerEvents="none"
          style={[StyleSheet.absoluteFill, shape]}
          glassEffectStyle="regular"
          colorScheme={onMedia ? 'dark' : theme.scheme}
        />
      ) : null}
      {solid ? null : flatFill || flatVeil ? (
        <View
          pointerEvents="none"
          style={[StyleSheet.absoluteFill, shape, { backgroundColor: flatFill ?? veilMidpoint(spec.veil) }]}
        />
      ) : (
        <LinearGradient
          pointerEvents="none"
          colors={spec.veil}
          start={ends.start}
          end={ends.end}
          style={[StyleSheet.absoluteFill, shape]}
        />
      )}
      <InsideGlassContext value={putsChildrenOnGlass(kind)}>{children}</InsideGlassContext>
    </View>
  );
}

export interface AccentSurfaceProps {
  cornerRadius: number;
  pressed?: boolean;
  /** A disabled primary: the chip fill, no gradient. */
  disabled?: boolean;
  shadow?: ShadowName;
  style?: StyleProp<ViewStyle>;
  onLayout?: (e: LayoutChangeEvent) => void;
  children?: ReactNode;
}

/** The amber primary's fill: the gold gradient, or its flat twin under Increase Contrast. */
export function AccentSurface({
  cornerRadius,
  pressed = false,
  disabled = false,
  shadow,
  style,
  onLayout,
  children,
}: AccentSurfaceProps) {
  const theme = useTheme();
  const { increaseContrast } = useAccessibilitySettings();
  const shape: ViewStyle = { borderRadius: cornerRadius, borderCurve: 'continuous' };
  const flat = increaseContrast || pressed || disabled;
  const fill = disabled ? theme.chip : pressed ? theme.accentPressed : theme.accent;
  return (
    <View
      onLayout={onLayout}
      style={[
        shape,
        {
          backgroundColor: flat ? fill : theme.accentGradient.end,
          borderWidth: increaseContrast ? size.outlineStrong : StyleSheet.hairlineWidth,
          borderColor: increaseContrast ? theme.borderControl : theme.accentGradient.edge,
        },
        shadow && !disabled ? shadowStyle(theme, shadow) : null,
        style,
      ]}
    >
      {flat ? null : (
        <LinearGradient
          pointerEvents="none"
          colors={[theme.accentGradient.start, theme.accentGradient.end]}
          style={[StyleSheet.absoluteFill, shape]}
        />
      )}
      {/* An opaque fill: whatever sits on it is not on glass. */}
      <InsideGlassContext value={false}>{children}</InsideGlassContext>
    </View>
  );
}
