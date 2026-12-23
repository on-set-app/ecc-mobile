// =============================================================================
// Material — glass, its veil or solid, for every surface the material
// component draws (DESIGN.md, Materials). Pure: no React, no native modules;
// the live settings are read by components/ui/chrome-material.tsx.
// -----------------------------------------------------------------------------
// Glass is for the chrome that floats over the content: round buttons, the
// tab bar, the floating dock, sheets and the controls laid over a photo. It
// is the system's regular Liquid Glass (expo-glass-effect), drawn only on
// iOS 26+ and only while the person allows transparency: Reduce Transparency
// and Increase Contrast both turn it off. Everywhere else (Android, web,
// older iOS) the same shape is drawn solid, so no screen depends on glass.
//
// The content layer (cards, tiles, list groups, chips, tags, fields, in-page
// buttons) is never glass: it is drawn in a plain tone, opaque everywhere,
// even inside a sheet.
//
// Glass never sits on glass. A glass-tone part inside a glass surface (a
// round secondary in the dock, a media button in the media panel) draws
// only its veil on the glass beneath it: `Veil`. Solid stays solid all the
// way down.
// =============================================================================

export const MaterialKinds = {
  /** Liquid Glass (the regular variant) with the tone's thin veil on it. */
  Glass: 'glass',
  /** A glass tone's veil alone, on the glass of the surface it sits in. */
  Veil: 'veil',
  /** Opaque: a plain tone's fill, or a glass tone's solid twin. */
  Solid: 'solid',
} as const;

export type MaterialKind = (typeof MaterialKinds)[keyof typeof MaterialKinds];

export interface MaterialSettings {
  platform: string;
  /** Liquid Glass can be rendered by this binary on this OS (iOS 26+). */
  glassAvailable: boolean;
  /** The Reduce Transparency accessibility setting. */
  reduceTransparency: boolean;
  /** The Increase Contrast setting (iOS darker system colours). */
  increaseContrast: boolean;
}

/** What is being drawn: its layer, and where it sits. */
export interface MaterialSurfaceRole {
  /** A glass tone (chrome over the content), as opposed to a plain content tone. */
  glassTone: boolean;
  /** The surface sits inside another surface that is drawn on glass. */
  insideGlass?: boolean;
  /**
   * The surface may mount its own glass view. False for a glass-tone part
   * that always sits inside another glass surface (the dock's secondaries).
   */
  ownsGlass?: boolean;
}

/** The only platform where the app draws glass. */
const GLASS_PLATFORM = 'ios';

/** True where glass may be drawn at all on this device, with these settings. */
export function glassAllowed(input: MaterialSettings): boolean {
  return (
    input.platform === GLASS_PLATFORM &&
    input.glassAvailable &&
    !input.reduceTransparency &&
    !input.increaseContrast
  );
}

/** The material of one surface. */
export function materialKind(input: MaterialSettings, role: MaterialSurfaceRole): MaterialKind {
  const { glassTone, insideGlass = false, ownsGlass = true } = role;
  if (!glassTone || !glassAllowed(input)) return MaterialKinds.Solid;
  if (insideGlass) return MaterialKinds.Veil;
  return ownsGlass ? MaterialKinds.Glass : MaterialKinds.Solid;
}

/** Whether a surface of this kind puts its children on glass. */
export function putsChildrenOnGlass(kind: MaterialKind): boolean {
  return kind !== MaterialKinds.Solid;
}

/**
 * Whether the system's touch response replaces the pressed fill: an
 * interactive part drawn on its own glass. Everywhere else (the veil, the
 * solid twin) a press swaps in the opaque pressed fill.
 */
export function systemPressResponse(kind: MaterialKind, interactive: boolean): boolean {
  return interactive && kind === MaterialKinds.Glass;
}
