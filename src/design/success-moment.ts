// =============================================================================
// The success moment (DESIGN.md, Shared parts): what SuccessScreen and its
// SuccessMark draw once something is done (an application sent, an offer
// accepted, a project sent, a plan changed). Kept free of React Native
// imports so the rules are unit-tested under plain Node.
//
//   - An ivory glass circle, 116 pt (80 on short screens), with two halo
//     rings and a check drawn in it.
//   - It pops in (scale 0.7 → 1 and a fade, 650 ms on the glass spring) and
//     the check draws itself 130 ms later, over 700 ms. Under the system
//     Reduce Motion setting both are simply there: no pop, no draw.
//   - Behind the screen, the moving ivory texture; in dark the amber one at
//     0.45 over the canvas. Under Reduce Motion, their stills.
// =============================================================================

import { motion } from './tokens';

/** The circle's edge on a normal screen and on a short one. */
export const SUCCESS_MARK_SIZE = 116;
export const SUCCESS_MARK_COMPACT_SIZE = 80;
/** Windows this tall or shorter get the compact circle (iPhone SE class). */
export const SUCCESS_MARK_COMPACT_MAX_HEIGHT = 690;
/** The gap between the circle and the title, normal and compact. */
export const SUCCESS_MARK_GAP = 40;
export const SUCCESS_MARK_COMPACT_GAP = 28;
/** The halo rings' reach beyond the circle, inner then outer. */
export const SUCCESS_MARK_HALOS = [10, 22] as const;

/** The check, in a 24-unit box: path, drawn edge, stroke and drawn length. */
export const SUCCESS_CHECK = {
  path: 'm4 12 5 5 11-11',
  size: 48,
  stroke: 1.6,
  /** Longer than the path (≈ 22.6 units), so a dash offset of this hides it whole. */
  length: 30,
} as const;
/** The check's share of the circle's edge, so the compact circle keeps the proportion. */
const CHECK_RATIO = SUCCESS_CHECK.size / SUCCESS_MARK_SIZE;

/** The body line's widest measure, and the action's. */
export const SUCCESS_BODY_MAX_WIDTH = 290;
export const SUCCESS_ACTION_MAX_WIDTH = 310;

export interface SuccessMarkMetrics {
  size: number;
  checkSize: number;
  gapBelow: number;
}

export function successMarkMetrics(windowHeight: number): SuccessMarkMetrics {
  const compact = windowHeight <= SUCCESS_MARK_COMPACT_MAX_HEIGHT;
  const size = compact ? SUCCESS_MARK_COMPACT_SIZE : SUCCESS_MARK_SIZE;
  return {
    size,
    checkSize: Math.round(size * CHECK_RATIO),
    gapBelow: compact ? SUCCESS_MARK_COMPACT_GAP : SUCCESS_MARK_GAP,
  };
}

export interface SuccessMarkEntrance {
  pop: {
    fromScale: number;
    fromOpacity: number;
    duration: number;
    easing: readonly [number, number, number, number];
  };
  draw: {
    delay: number;
    duration: number;
    easing: readonly [number, number, number, number];
  };
}

/** CSS `ease`, the check's draw. */
const EASE = [0.25, 0.1, 0.25, 1] as const;

const ENTRANCE: SuccessMarkEntrance = {
  pop: { fromScale: 0.7, fromOpacity: 0, duration: 650, easing: motion.easing.spring },
  draw: { delay: 130, duration: 700, easing: EASE },
};

/**
 * The circle's entrance, or null when the mark is shown at once: the system
 * Reduce Motion setting is on. Only the system setting counts here.
 */
export function successMarkEntrance(settings: { reduceMotion: boolean }): SuccessMarkEntrance | null {
  return settings.reduceMotion ? null : ENTRANCE;
}

export const BackdropTextures = {
  Ivory: 'ivory',
  Amber: 'amber',
} as const;
export type BackdropTexture = (typeof BackdropTextures)[keyof typeof BackdropTextures];

export interface SuccessBackdrop {
  texture: BackdropTexture;
  /** Opacity of the texture over the canvas. */
  opacity: number;
}

/** The amber texture's opacity over the dark canvas. */
export const DARK_TEXTURE_OPACITY = 0.45;

/** The texture behind a success screen, by colour scheme. */
export function successBackdrop(scheme: 'light' | 'dark'): SuccessBackdrop {
  return scheme === 'dark'
    ? { texture: BackdropTextures.Amber, opacity: DARK_TEXTURE_OPACITY }
    : { texture: BackdropTextures.Ivory, opacity: 1 };
}
