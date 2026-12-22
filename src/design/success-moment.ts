// =============================================================================
// The success moment (DESIGN.md, Shared parts): what SuccessScreen and its
// SuccessMark draw once something is done (an application sent, an offer
// accepted, a project sent, an account set up), and the rule every other
// success moment follows (QuietFadeIn). Kept free of React Native imports so
// the rules are unit-tested under plain Node.
//
//   - An ivory glass circle, 116 pt (80 on short screens), with two halo
//     rings and a check in it, drawn whole.
//   - Minimal motion: the mark and the title fade in once, opacity only,
//     over `motion.duration.base` on the standard curve. No scale, no
//     spring, no drawing. Under the system Reduce Motion setting they are
//     simply there.
//   - Behind the screen, the plain canvas: nothing moves behind it.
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

/** The check, in a 24-unit box: path, drawn edge and stroke. */
export const SUCCESS_CHECK = {
  path: 'm4 12 5 5 11-11',
  size: 48,
  stroke: 1.6,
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

export interface SuccessEntrance {
  /** Opacity only: no scale, no spring, no drawing. */
  fromOpacity: number;
  duration: number;
  easing: readonly [number, number, number, number];
}

/** The one quiet entrance: a short fade on the standard curve. */
export const SUCCESS_ENTRANCE: SuccessEntrance = {
  fromOpacity: 0,
  duration: motion.duration.base,
  easing: motion.easing.standard,
};

/**
 * How a success moment arrives, or null when it is simply there: the system
 * Reduce Motion setting is on. Only the system setting counts here.
 */
export function successEntrance(settings: { reduceMotion: boolean }): SuccessEntrance | null {
  return settings.reduceMotion ? null : SUCCESS_ENTRANCE;
}
