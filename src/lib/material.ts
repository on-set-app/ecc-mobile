// =============================================================================
// Material — glass, its veil or solid, for every surface the material
// component draws (DESIGN.md, Materials). Pure: no React, no native modules;
// the live settings are read by components/ui/chrome-material.tsx.
// -----------------------------------------------------------------------------
// The rule, as in Apple's own apps:
//   you tap it, and it sits on the page or floats   glass, always
//   you tap it, inside a card or a sheet            solid (the gold primary
//                                                   is the one exception)
//   you read it                                     solid
// Glass is the system's regular Liquid Glass (expo-glass-effect), drawn
// only on iOS 26+ and only while the person allows transparency: Reduce
// Transparency and Increase Contrast both turn it off. Everywhere else
// (Android, web, older iOS) the same shape is drawn solid, so no screen
// depends on glass.
//
// Glass tones: round buttons, the dock's pieces, sheets, the
// controls laid over a photo, the gold primary and the toast are glass
// wherever they sit. The page controls (secondary buttons, chips, search)
// are glass on the page itself and solid inside content: a card or a sheet.
// The content layer (cards, tiles, list groups, tags, fields) is a plain
// tone, opaque everywhere.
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
   * A page control (a secondary button, a chip, the search field): glass on
   * the page, solid inside content (a card or a sheet).
   */
  pageControl?: boolean;
  /** The surface sits inside content: a card, a list group, a sheet. */
  insideContent?: boolean;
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
  const { glassTone, insideGlass = false, ownsGlass = true, pageControl = false, insideContent = false } = role;
  if (!glassTone || !glassAllowed(input)) return MaterialKinds.Solid;
  // Tapped inside a card or a sheet: solid (no glass on content).
  if (pageControl && insideContent) return MaterialKinds.Solid;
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

/**
 * Whether the app draws a hairline rim round a surface of this kind. The
 * system's glass draws its own edge, so a surface on its own glass takes
 * none (a second line over Apple's reads as a double outline). Solid
 * surfaces (Android, iOS before 26, Reduce Transparency, Increase Contrast,
 * and every plain tone) keep their rim, and so does a veil on another
 * surface's glass: the system's edge runs round that surface, not round it.
 */
export function drawsRim(kind: MaterialKind): boolean {
  return kind !== MaterialKinds.Glass;
}
