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
  isPageControlTone,
  shadows,
  size,
  type MaterialTone,
  type ShadowName,
} from '@/src/design/tokens';
import {
  drawsRim,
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
// What you tap is glass where it sits on the page or floats: the dock's
// pieces, round buttons, sheets, the controls laid over a photo,
// the gold primary and the toast, each a glass tone (`color.material`,
// src/design/tokens.ts). The page controls (secondary buttons, chips, the
// search field) are glass on the page and their solid twin inside content
// (a card, a list group, a sheet). What you read (cards, tiles, list groups,
// tags, fields) is a plain tone: its opaque fill, always.
//
//   glass tone, iOS 26+, transparency allowed
//                         the system's regular Liquid Glass (expo-glass-
//                         effect) under the tone's thin veil
//   glass tone inside another glass surface
//                         the veil alone (never glass on glass)
//   everything else       opaque: the plain tone's fill, or the glass tone's
//                         solid twin, with its rim and its shadow
//   inside a sheet        its round close button, chips at rest and secondary
//                         buttons wear the sheet's one warm tint (`sheetTint`)
//                         over its veil or solid fill, flat, with no rim but
//                         the Increase Contrast outline (DESIGN.md, Sheets)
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
// AccentSurface is the gold primary: gold-tinted glass with its gold veil
// where glass is allowed (the veil alone on another glass surface), and the
// gold gradient where it is not; under Increase Contrast the flat `accent`
// with a control outline.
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
 * Whether the system draws its own bars (the navigation bar, the tab bar) in
 * Liquid Glass: iOS 26+ running the Liquid Glass design. The native header
 * leaves its background to the system then (useNativeHeaderStyle).
 */
export function systemBarsAreGlass(): boolean {
  return Platform.OS === 'ios' && canRenderGlass();
}

/**
 * Where a surface may be a glass view at all: iOS. Fixed for the life of the
 * app, so the view a surface is built from never changes with a setting.
 */
const GLASS_PLATFORM_VIEWS = Platform.OS === 'ios';

/** Whether the surface being drawn sits inside a surface drawn on glass. */
const InsideGlassContext = createContext(false);

/**
 * Whether the surface being drawn sits inside content: a card, a list group,
 * a field or a sheet. A page control there is solid (src/lib/material.ts).
 */
const InsideContentContext = createContext(false);

/**
 * Whether the surface being drawn sits inside a sheet (SheetPanel). Its round
 * close button, chips at rest and secondary buttons there take the sheet's
 * one warm tint (`sheetTint`, DESIGN.md Sheets), and its chips the sheet size.
 */
const InsideSheetContext = createContext(false);

/** Whether the part being drawn sits inside a sheet (the sheet chip size). */
export function useInsideSheet(): boolean {
  return use(InsideSheetContext);
}

/** The tones that take the sheet's warm tint inside a sheet. */
const SHEET_TINTED_TONES: ReadonlySet<MaterialTone> = new Set<MaterialTone>(['roundButton', 'pageButton', 'pageChip']);
/** The tones drawn without a rim inside a sheet (the tinted ones and a chosen chip), as the design draws them. */
const SHEET_RIMLESS_TONES: ReadonlySet<MaterialTone> = new Set<MaterialTone>([...SHEET_TINTED_TONES, 'pageChipOn']);

/** The tones that hold content: every plain tone, and the sheet. */
function holdsContent(tone: MaterialTone): boolean {
  return !isGlassTone(tone) || tone === 'sheet';
}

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

/** Glass, veil or solid for a surface of this tone drawn here, live. */
export function useMaterialKind(tone: MaterialTone, ownsGlass = true): MaterialKind {
  return materialKind(useMaterialSettings(), {
    glassTone: isGlassTone(tone),
    insideGlass: use(InsideGlassContext),
    pageControl: isPageControlTone(tone),
    insideContent: use(InsideContentContext),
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
export function GlassGroup({ spacing = 0, ...props }: ViewProps & { spacing?: number }) {
  // Spacing 0: the circles stay apart; they merge only if they touch. A
  // larger spacing lets neighbours blend as they come and go (the dock's
  // pieces, a row of chips).
  return GLASS_PLATFORM_VIEWS ? <GlassContainer spacing={spacing} {...props} /> : <View {...props} />;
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
   * The sheet's warm tint in place of the tone's own fill and veil, and no
   * rim but the Increase Contrast outline. Automatic for a round button, a
   * chip at rest or a secondary button inside a sheet; a sheet's close button
   * asks for it on a modal page too, so both bars look the same.
   */
  tinted?: boolean;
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
 * control and sheet tones, whose light edge would vanish where they
 * meet the canvas, take the `border` hairline.
 */
function restingEdge(theme: Theme, tone: MaterialTone): string {
  return tone === 'control' || tone === 'sheet' ? theme.border : theme.material[tone].edge;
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
  tinted = false,
  ownGlass = true,
  style,
  children,
  ...rest
}: MaterialSurfaceProps) {
  const theme = useTheme();
  const kind = useMaterialKind(tone, ownGlass);
  const insideContent = use(InsideContentContext);
  const insideSheet = use(InsideSheetContext);
  // Inside a sheet its controls wear the one warm tint, flat, with no rim
  // of their own (Increase Contrast keeps the outline) and no lift.
  const sheetTinted = tinted || (insideSheet && SHEET_TINTED_TONES.has(tone));
  const sheetRimless = sheetTinted || (insideSheet && SHEET_RIMLESS_TONES.has(tone));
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
  // casts its own shadow and draws its own edge, so a surface on its own
  // glass takes no rim of ours (src/lib/material.ts, drawsRim); a veil on
  // another surface's glass keeps the tone's light edge.
  const rim: ViewStyle =
    rimless || !drawsRim(kind) || (sheetRimless && !increaseContrast)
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
  const flatFill = showsPressed
    ? pressedFill
    : (fill ?? (sheetTinted ? theme.sheetTint : solid ? spec.solid : undefined));
  const ends = gradientEnds(rtl);
  const glassProps =
    Frame === GlassView
      ? {
          // Regular, never clear: the variant that keeps text legible.
          glassEffectStyle: onOwnGlass ? ('regular' as const) : ('none' as const),
          isInteractive: interactive,
          tintColor: onOwnGlass ? spec.tint : undefined,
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
        solid && shadow && !sheetTinted ? shadowStyle(theme, shadow) : null,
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
      <InsideSheetContext value={tone === 'sheet' || insideSheet}>
        <InsideContentContext value={holdsContent(tone) || insideContent}>
          <InsideGlassContext value={putsChildrenOnGlass(kind)}>{children}</InsideGlassContext>
        </InsideContentContext>
      </InsideSheetContext>
    </Frame>
  );
}

export interface AccentSurfaceProps {
  cornerRadius: number;
  pressed?: boolean;
  /** A disabled primary: the chip fill, no gradient and no glass. */
  disabled?: boolean;
  /** A touch target: on its own glass the system answers the finger, with no pressed fill. */
  interactive?: boolean;
  shadow?: ShadowName;
  style?: StyleProp<ViewStyle>;
  onLayout?: (e: LayoutChangeEvent) => void;
  children?: ReactNode;
}

/**
 * The gold primary. Where glass is allowed: gold-tinted Liquid Glass under
 * the `goldButton` tone's gold veil (the veil alone on another glass surface,
 * never glass on glass). Elsewhere: the gold gradient, or its flat twin
 * under Increase Contrast. Disabled is the chip fill in every material.
 */
export function AccentSurface({
  cornerRadius,
  pressed = false,
  disabled = false,
  interactive = false,
  shadow,
  style,
  onLayout,
  children,
}: AccentSurfaceProps) {
  const theme = useTheme();
  const rtl = useIsRtl();
  const { increaseContrast } = useAccessibilitySettings();
  const kind = useMaterialKind('goldButton');
  const spec = theme.material.goldButton;
  const shape: ViewStyle = { borderRadius: cornerRadius, borderCurve: 'continuous' };
  // Disabled is a state swap onto the chip fill, so it is drawn solid.
  const solid = disabled || kind === MaterialKinds.Solid;
  const onOwnGlass = !disabled && kind === MaterialKinds.Glass;
  const showsPressed = pressed && !systemPressResponse(disabled ? MaterialKinds.Solid : kind, interactive);
  const flat = solid && (increaseContrast || pressed || disabled);
  const fill = disabled ? theme.chip : pressed ? theme.accentPressed : theme.accent;
  const ends = gradientEnds(rtl);
  // One tree in every material (see MaterialSurface): a glass view on iOS
  // whose effect is none while the primary is drawn solid.
  const Frame = GLASS_PLATFORM_VIEWS ? GlassView : View;
  const glassProps =
    Frame === GlassView
      ? {
          glassEffectStyle: onOwnGlass ? ('regular' as const) : ('none' as const),
          isInteractive: interactive && onOwnGlass,
          tintColor: onOwnGlass ? spec.tint : undefined,
          colorScheme: theme.scheme,
        }
      : null;
  return (
    <Frame
      {...glassProps}
      onLayout={onLayout}
      style={[
        shape,
        {
          backgroundColor: solid ? (flat ? fill : theme.accentGradient.end) : undefined,
          // On its own glass the system draws the edge; ours would double it.
          borderWidth: onOwnGlass ? 0 : increaseContrast ? size.outlineStrong : StyleSheet.hairlineWidth,
          borderColor: increaseContrast ? theme.borderControl : solid ? theme.accentGradient.edge : spec.edge,
        },
        solid && shadow && !disabled ? shadowStyle(theme, shadow) : null,
        style,
      ]}
    >
      {solid ? (
        flat ? null : (
          <LinearGradient
            pointerEvents="none"
            colors={[theme.accentGradient.start, theme.accentGradient.end]}
            style={[StyleSheet.absoluteFill, shape]}
          />
        )
      ) : showsPressed ? (
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, shape, { backgroundColor: theme.accentPressed }]} />
      ) : spec.veil ? (
        <LinearGradient
          pointerEvents="none"
          colors={spec.veil}
          start={ends.start}
          end={ends.end}
          style={[StyleSheet.absoluteFill, shape]}
        />
      ) : null}
      {/* The label sits on the gold veil, which carries it: not on bare glass. */}
      <InsideGlassContext value={false}>{children}</InsideGlassContext>
    </Frame>
  );
}
