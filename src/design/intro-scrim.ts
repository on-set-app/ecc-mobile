import { color } from './tokens';

// =============================================================================
// Intro photo scrim (round 4, E1).
// -----------------------------------------------------------------------------
// The intro's headline is amber text on a photograph. A photo can be any
// brightness, so the text never sits on the photo itself: it sits on a panel
// of slate ink at `panelOpacity`, and a gradient above the panel fades that
// ink in from nothing. The opacities are chosen so the amber headline and the
// white subline both hold 4.5:1 even over pure white (intro-scrim.test.ts).
// =============================================================================

export const INTRO_SCRIM = {
  /** The ink the scrim is made of. */
  ink: color.slateInk,
  /** Top of the fade: clear. */
  fadeFromOpacity: 0,
  /** Behind the headline, subline, dots and button. */
  panelOpacity: 0.8,
  /** Height of the fade above the text panel. */
  fadeHeight: 200,
  /** Behind the status bar and the top controls; fades out downward. */
  topOpacity: 0.5,
  topHeight: 140,
  /** Fill of the Skip pill (white label on a photo). */
  pillOpacity: 0.6,
} as const;

function channel(hex: string, index: number): number {
  return parseInt(hex.replace('#', '').slice(index * 2, index * 2 + 2), 16);
}

function linear(value: number): number {
  const v = value / 255;
  return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
}

function luminance(rgb: readonly [number, number, number]): number {
  return 0.2126 * linear(rgb[0]) + 0.7152 * linear(rgb[1]) + 0.0722 * linear(rgb[2]);
}

function rgbOf(hex: string): [number, number, number] {
  return [channel(hex, 0), channel(hex, 1), channel(hex, 2)];
}

/** The scrim ink at `opacity`, as a style colour. */
export function introScrimColor(opacity: number): string {
  const [r, g, b] = rgbOf(INTRO_SCRIM.ink);
  return `rgba(${r}, ${g}, ${b}, ${opacity})`;
}

/**
 * WCAG contrast of `fg` text on the scrim ink laid at `opacity` over a
 * `photo` pixel. Colours are #RRGGBB.
 */
export function contrastOverScrim(fg: string, photo: string, opacity: number): number {
  const ink = rgbOf(INTRO_SCRIM.ink);
  const under = rgbOf(photo);
  const mixed: [number, number, number] = [
    ink[0] * opacity + under[0] * (1 - opacity),
    ink[1] * opacity + under[1] * (1 - opacity),
    ink[2] * opacity + under[2] * (1 - opacity),
  ];
  const a = luminance(rgbOf(fg));
  const b = luminance(mixed);
  const [light, dark] = a > b ? [a, b] : [b, a];
  return (light + 0.05) / (dark + 0.05);
}
