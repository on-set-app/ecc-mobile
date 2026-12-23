import {
  GlassContainer,
  GlassView,
  isGlassEffectAPIAvailable,
  isLiquidGlassAvailable,
} from 'expo-glass-effect';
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
  isGlassTone,
  isMediaGlassTone,
  shadows,
  size,
  type MaterialTone,
  type ShadowName,
} from '@/src/design/tokens';
import {
  glassAllowed,
  materialKind,
  MaterialKinds,
  putsChildrenOnGlass,
  systemPressResponse,
  type MaterialKind,
  type MaterialSettings,
} from '@/src/lib/material';

// =============================================================================
// Material — the one place the app draws glass (DESIGN.md, Materials).
//
// Glass is for chrome over the content: the tab bar, the floating dock,
// round buttons, sheets and the controls laid over a photo, each a glass
// tone (`color.material`, src/design/tokens.ts). The content layer (cards,
// tiles, list groups, chips, tags, fields, in-page buttons) is a plain tone:
// its opaque fill, always.
//
//   glass tone, iOS 26+, transparency allowed
//                         the system's regular Liquid Glass (expo-glass-
//                         effect) under the tone's thin veil
//   glass tone inside another glass surface
//                         the veil alone (never glass on glass)
//   everything else       opaque: the plain tone's fill, or the glass tone's
//                         solid twin, with its rim and its shadow
//
// The decision is src/lib/material.ts (tested); this reads the live settings
// and draws it. src/design/glass-usage.test.ts holds the rules. The
// accessibility settings come from the root provider
// (hooks/use-accessibility-settings.tsx), read once for the whole app.
//
// Text on glass: the regular variant adapts to what is behind it, and the
// veil under our inks keeps them at a minimum contrast over a pure black or
// a pure white backdrop even with the glass set to clear in iOS 26/27
// (scripts/check-contrast.ts). The glass follows the app's theme, not only
// the system's, so it never turns light under the dark theme's light ink.
//
// Pressing: a touch target on its own glass (`interactive`) gets the
// system's touch response (the glass lifts and glows under the finger), and
// draws no pressed fill. Everywhere else, pressed swaps in the opaque
// `pressedFill`, a cue that needs no motion.
//
// The media tones (a panel or a button on a photo, Welcome) do not follow
// the theme: their glass is drawn dark, their pressed fill is their own
// solid twin and their Increase Contrast rim is light, in both themes.
//
// AccentSurface is the amber primary's gradient fill. It is not glass, but
// it has a twin too: under Increase Contrast it is the flat `accent` with a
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

/**
 * Where a surface may be a glass view at all: iOS. Fixed for the life of the
 * app, so the view a surface is built from never changes with a setting.
 */
const GLASS_PLATFORM_VIEWS = Platform.OS === 'ios';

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

/** Glass, veil or solid for a surface of this tone drawn here, live. */
export function useMaterialKind(tone: MaterialTone, ownsGlass = true): MaterialKind {
  return materialKind(useMaterialSettings(), {
    glassTone: isGlassTone(tone),
    insideGlass: use(InsideGlassContext),
    ownsGlass,
  });
}

/**
 * Whether a touch target of this tone, drawn here, gets the system's touch
 * response on its own glass. A control that adds its own ripple and press
 * scale leaves them out then: the glass already answers the finger.
 */
export function useSystemPressResponse(tone: MaterialTone | undefined, ownsGlass = true): boolean {
  const kind = useMaterialKind(tone ?? 'card', ownsGlass);
  return tone !== undefined && systemPressResponse(kind, true);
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

/**
 * Round glass buttons set side by side (a header's actions, the detail top
 * bar's trailing buttons). On iOS it is the system's glass container, so the
 * buttons' glass is drawn as one group and blends only where they touch;
 * elsewhere, and for buttons drawn solid, it is a plain row.
 */
export function GlassGroup(props: ViewProps) {
  // Spacing 0: the circles stay apart; they merge only if they touch.
  return GLASS_PLATFORM_VIEWS ? <GlassContainer spacing={0} {...props} /> : <View {...props} />;
}

export interface MaterialSurfaceProps extends Omit<ViewProps, 'style' | 'children'> {
  tone: MaterialTone;
  cornerRadius: number;
  /** Pressed: the opaque pressed fill, unless the system answers the touch (`interactive`). */
  pressed?: boolean;
  /**
   * A touch target. On its own glass it gets the system's touch response and
   * no pressed fill. Leave it off for a surface that only holds controls (the
   * dock, a sheet).
   */
  interactive?: boolean;
  /** Selected fill (a segment thumb). Overrides the tone. */
  fill?: string;
  /** The lift of an opaque surface. Glass casts its own. */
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
   * A glass-tone part that always sits inside another glass surface (the
   * dock's round secondaries) passes false: it never mounts a glass view of
   * its own, and draws its veil on the glass it sits in.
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
 * The rim of an opaque surface. A card keeps its own edge, white in light,
 * as the design draws it: the white fill and the faint lift set it off the
 * canvas, and a grey hairline round every card reads as a grey frame. The
 * control, bar and sheet tones, whose light edge would vanish where they
 * meet the canvas, take the `border` hairline.
 */
function restingEdge(theme: Theme, tone: MaterialTone): string {
  return tone === 'control' || tone === 'bar' || tone === 'sheet' ? theme.border : theme.material[tone].edge;
}

/**
 * A surface in its material. Children sit on top and know whether they are
 * on glass, so a glass-tone part inside it draws only its veil.
 */
export function MaterialSurface({
  tone,
  cornerRadius,
  pressed = false,
  interactive = false,
  fill,
  shadow,
  rimless = false,
  corners = 'all',
  openEdges,
  ownGlass = true,
  style,
  children,
  ...rest
}: MaterialSurfaceProps) {
  const theme = useTheme();
  const kind = useMaterialKind(tone, ownGlass);
  const { increaseContrast } = useAccessibilitySettings();
  const rimWidth = useRimWidth();
  const rtl = useIsRtl();
  const spec = theme.material[tone];
  const onMedia = isMediaGlassTone(tone);
  const solid = kind === MaterialKinds.Solid;
  const onOwnGlass = kind === MaterialKinds.Glass;
  // The view this surface is built from never changes with a setting: a
  // glass-tone surface that may own glass is a glass view on iOS (its effect
  // set to none while it is drawn solid), a plain view elsewhere. Its
  // children sit inside it, so the system's touch response reaches them.
  const Frame = GLASS_PLATFORM_VIEWS && isGlassTone(tone) && ownGlass ? GlassView : View;
  const shape: ViewStyle =
    corners === 'top'
      ? { borderTopStartRadius: cornerRadius, borderTopEndRadius: cornerRadius, borderCurve: 'continuous' }
      : corners === 'bottom'
        ? { borderBottomStartRadius: cornerRadius, borderBottomEndRadius: cornerRadius, borderCurve: 'continuous' }
        : corners === 'none'
          ? {}
          : { borderRadius: cornerRadius, borderCurve: 'continuous' };
  // An opaque surface carries its tone's shadow and a resting rim. Glass
  // casts its own shadow; on glass the rim is the tone's light edge.
  const rim: ViewStyle = rimless
    ? {}
    : {
        borderWidth: rimWidth,
        borderColor: increaseContrast
          ? onMedia
            ? color.onMedia.secondary
            : theme.borderControl
          : solid
            ? restingEdge(theme, tone)
            : spec.edge,
        ...(openEdges?.top ? { borderTopWidth: 0 } : null),
        ...(openEdges?.bottom ? { borderBottomWidth: 0 } : null),
      };
  // An opaque fill for a solid surface, a pressed one or a selected one. On
  // its own glass a touch target is answered by the glass, not by a fill.
  const pressedFill = onMedia ? spec.solid : theme.pressedFill;
  const showsPressed = pressed && !systemPressResponse(kind, interactive);
  const flatFill = showsPressed ? pressedFill : (fill ?? (solid ? spec.solid : undefined));
  const ends = gradientEnds(rtl);
  const glassProps =
    Frame === GlassView
      ? {
          // Regular, never clear: the variant that keeps text legible.
          glassEffectStyle: onOwnGlass ? ('regular' as const) : ('none' as const),
          isInteractive: interactive,
          // The app's theme, not only the system's (dark for a media tone).
          colorScheme: onMedia ? ('dark' as const) : theme.scheme,
        }
      : null;

  // ONE tree in every material, with a null where a layer is not drawn: a
  // settings change (Reduce Transparency on) swaps layers without
  // remounting the children, so a focused field keeps its text.
  return (
    <Frame
      {...rest}
      {...glassProps}
      style={[
        shape,
        rim,
        solid ? { backgroundColor: flatFill } : null,
        solid && shadow ? shadowStyle(theme, shadow) : null,
        style,
      ]}
    >
      {solid ? null : flatFill ? (
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, shape, { backgroundColor: flatFill }]} />
      ) : spec.veil ? (
        <LinearGradient
          pointerEvents="none"
          colors={spec.veil}
          start={ends.start}
          end={ends.end}
          style={[StyleSheet.absoluteFill, shape]}
        />
      ) : null}
      <InsideGlassContext value={putsChildrenOnGlass(kind)}>{children}</InsideGlassContext>
    </Frame>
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
