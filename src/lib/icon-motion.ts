// =============================================================================
// Icon motion — which effect an icon plays when its state changes.
// See docs/design/motion-guideline.md. Pure: no React, no native modules.
// -----------------------------------------------------------------------------
// Motion marks a state CHANGE (here: a tab becoming selected). It never plays
// on first mount, on a re-render, or on deselection, and Reduce Motion turns
// it off entirely — the instant outline → filled swap is the whole feedback.
// =============================================================================

export const IconMotions = {
  /** iOS: SF Symbol bounce through expo-symbols `animationSpec`. */
  SymbolBounce: 'symbol-bounce',
  /** Android and custom glyphs: one short Reanimated scale spring. */
  ScaleSpring: 'scale-spring',
  /** No movement. */
  None: 'none',
} as const;

export type IconMotion = (typeof IconMotions)[keyof typeof IconMotions];

const SYMBOL_EFFECT_PLATFORM = 'ios';
const SCALE_SPRING_PLATFORM = 'android';

/**
 * Whether a tab is the selected tab, from the TAB NAVIGATOR's own state: the
 * key of its focused route against this tab's route key.
 *
 * Deliberately not screen focus (`useIsFocused`): that also goes false while
 * a pushed screen or a modal covers the tabs and true again on return, which
 * would read as a fresh selection though no tab changed.
 */
export function isTabSelected(input: {
  focusedRouteKey: string | undefined;
  routeKey: string;
}): boolean {
  return input.focusedRouteKey !== undefined && input.focusedRouteKey === input.routeKey;
}

export function iconSelectMotion(input: {
  platform: string;
  reduceMotion: boolean;
  /** Selected on the previous render. */
  wasSelected: boolean;
  /** Selected now. */
  isSelected: boolean;
}): IconMotion {
  if (input.reduceMotion) return IconMotions.None;
  // Only the off → on edge moves. Staying selected (a re-render) and being
  // deselected do not.
  if (input.wasSelected || !input.isSelected) return IconMotions.None;
  if (input.platform === SYMBOL_EFFECT_PLATFORM) return IconMotions.SymbolBounce;
  if (input.platform === SCALE_SPRING_PLATFORM) return IconMotions.ScaleSpring;
  return IconMotions.None;
}

/** The select effect, in numbers. Named in docs/design/motion-guideline.md. */
export const ICON_SELECT_MOTION = {
  /** Scale the glyph starts from before it springs back to 1. */
  springFromScale: 0.86,
  /** Perceptual duration of the spring, ms. */
  springDurationMs: 200,
  /** <1 = a single small overshoot; 1 would be no bounce at all. */
  springDampingRatio: 0.6,
  /**
   * How long the SF Symbol effect stays attached, ms. expo-symbols replays an
   * attached effect on every prop update, so it is detached once it has
   * played; a bounce is well under this.
   */
  symbolEffectWindowMs: 1000,
} as const;
