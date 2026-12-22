// =============================================================================
// Material — glass or its solid twin, for every glass surface in the app
// (DESIGN.md, Materials). Pure: no React, no native modules; the live
// settings are read by components/ui/chrome-material.tsx.
// -----------------------------------------------------------------------------
// Glass (expo-glass-effect Liquid Glass) only on iOS 26+, and only while the
// person allows transparency: Reduce Transparency and Increase Contrast both
// turn it off. Everywhere else — Android, web, older iOS — the same shape is
// drawn solid, so iOS and Android look alike and no screen depends on glass.
//
// Glass never sits on glass. A surface inside another glass surface (a chip
// on a card, a round button in the dock) draws only its veil on the glass
// beneath it: `Veil`. Solid stays solid all the way down.
//
// Glass views are costly, so only a surface that OWNS glass mounts one: a
// floating or single part (the tab bar, the dock, round buttons, sheets, a
// search field, a segmented control, a button). Parts repeated per row —
// cards, tiles, list groups, chips, tags — never own glass: where glass is
// allowed they draw the veil alone, over whatever is beneath them.
// =============================================================================

export const MaterialKinds = {
  /** Liquid Glass with the tone's veil on it. */
  Glass: 'glass',
  /** The tone's veil alone, on the glass of the surface it sits in. */
  Veil: 'veil',
  /** The solid twin: the tone's opaque fill, rim and shadow. */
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

/**
 * The material of one surface. `insideGlass`: the surface sits inside
 * another surface that is drawn on glass. `ownsGlass`: the surface may mount
 * its own glass view (false for parts repeated per row in a list).
 */
export function materialKind(
  input: MaterialSettings,
  insideGlass = false,
  ownsGlass = true,
): MaterialKind {
  if (!glassAllowed(input)) return MaterialKinds.Solid;
  return insideGlass || !ownsGlass ? MaterialKinds.Veil : MaterialKinds.Glass;
}

/** Whether a surface of this kind puts its children on glass. */
export function putsChildrenOnGlass(kind: MaterialKind): boolean {
  return kind !== MaterialKinds.Solid;
}

const RGBA = /^rgba\(\s*(\d+(?:\.\d+)?),\s*(\d+(?:\.\d+)?),\s*(\d+(?:\.\d+)?),\s*([\d.]+)\s*\)$/;

/**
 * The flat colour halfway along a veil's two stops, as `rgba()` with whole
 * channels. A surface drawn one row at a time (ListGroupCell) uses it in
 * place of the diagonal gradient, which would restart at every row and
 * stripe the card at each separator. A stop that is not `rgba()` is returned
 * as it is (the start stop).
 */
export function veilMidpoint(veil: readonly [string, string]): string {
  const [start, end] = veil.map((stop) => RGBA.exec(stop));
  if (!start || !end) return veil[0];
  const channel = (i: number) => Math.round((Number(start[i]) + Number(end[i])) / 2);
  const alpha = Math.round(((Number(start[4]) + Number(end[4])) / 2) * 1000) / 1000;
  return `rgba(${channel(1)}, ${channel(2)}, ${channel(3)}, ${alpha})`;
}
