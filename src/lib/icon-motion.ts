// =============================================================================
// Icon motion — which effect an icon plays when its state changes.
// See docs/design/motion-guideline.md. Pure: no React, no native modules.
// -----------------------------------------------------------------------------
// Motion marks a state CHANGE: a tab or tile becoming selected, a success, an
// empty state appearing. It never plays on a re-render or on deselection, only
// on first mount where the case says so (an empty state's entrance), and
// Reduce Motion turns it off entirely — the instant state swap (outline →
// filled, empty → checked) is the whole feedback.
//
// Every animated icon renders through AnimatedIcon
// (src/design/components/AnimatedIcon.tsx), which asks this module what to
// play. The component never decides on its own.
// =============================================================================

export const IconMotions = {
  /** iOS: SF Symbol bounce through expo-symbols `animationSpec`. */
  SymbolBounce: 'symbol-bounce',
  /** Android and custom glyphs: one short Reanimated scale spring. */
  ScaleSpring: 'scale-spring',
  /** Entrance (all platforms): fade in from transparent with a slight scale. */
  AppearIn: 'appear-in',
  /** No movement. */
  None: 'none',
} as const;

export type IconMotion = (typeof IconMotions)[keyof typeof IconMotions];

const SYMBOL_EFFECT_PLATFORM = 'ios';
const SCALE_SPRING_PLATFORM = 'android';
/** Platforms that play any icon motion at all (web does not). */
const MOTION_PLATFORMS: readonly string[] = [SYMBOL_EFFECT_PLATFORM, SCALE_SPRING_PLATFORM];

/** What an animated icon plays when it is triggered. */
export const IconEffects = {
  /** Select and success: one bounce (SF Symbol) or scale spring (any other glyph). */
  Bounce: 'bounce',
  /** Empty states and art that arrives with a success: one gentle entrance. */
  Appear: 'appear',
} as const;

export type IconEffect = (typeof IconEffects)[keyof typeof IconEffects];

/** What the icon is drawn with: an SF Symbol can play a native effect on iOS. */
export const IconGlyphs = {
  SfSymbol: 'sf-symbol',
  Custom: 'custom',
} as const;

export type IconGlyph = (typeof IconGlyphs)[keyof typeof IconGlyphs];

/**
 * The value an AnimatedIcon watches. A change to an "on" value plays the
 * effect; a change to an "off" value (null, undefined, false) never does, so
 * deselecting is silent. A counter works too: every bump is a new change.
 */
export type IconTrigger = string | number | boolean | null | undefined;

function isTriggerOff(trigger: IconTrigger): boolean {
  return trigger === null || trigger === undefined || trigger === false;
}

/** The motion an effect maps to on a platform, before any edge rules. */
function effectMotion(input: { platform: string; effect: IconEffect; glyph: IconGlyph }): IconMotion {
  if (!MOTION_PLATFORMS.includes(input.platform)) return IconMotions.None;
  if (input.effect === IconEffects.Appear) return IconMotions.AppearIn;
  // expo-symbols effects exist only for SF Symbols, and only on iOS; any
  // other glyph (our SVGs, Material icons) springs on every platform.
  if (input.platform === SYMBOL_EFFECT_PLATFORM && input.glyph === IconGlyphs.SfSymbol) {
    return IconMotions.SymbolBounce;
  }
  return IconMotions.ScaleSpring;
}

interface IconMotionContext {
  platform: string;
  reduceMotion: boolean;
  effect: IconEffect;
  glyph: IconGlyph;
}

/**
 * The motion when an AnimatedIcon first mounts. Silent unless the case plays
 * on arrival (`playOnMount`: an empty state appearing, a success screen
 * opening) and Reduce Motion is off.
 */
export function iconMountMotion(input: IconMotionContext & { playOnMount: boolean }): IconMotion {
  if (input.reduceMotion || !input.playOnMount) return IconMotions.None;
  return effectMotion(input);
}

/**
 * The motion when an AnimatedIcon's trigger may have changed between two
 * renders. Plays only on a change to an "on" value: the same value again (a
 * re-render, a screen regaining focus) and a change to "off" are silent.
 */
export function iconTriggerMotion(
  input: IconMotionContext & { previous: IconTrigger; current: IconTrigger },
): IconMotion {
  if (input.reduceMotion) return IconMotions.None;
  if (Object.is(input.previous, input.current) || isTriggerOff(input.current)) {
    return IconMotions.None;
  }
  return effectMotion(input);
}

/**
 * Whether an entrance should play when its art mounts. Art that can unmount
 * and remount while its state stays on screen (hidden at big text sizes or
 * in a short landscape window, then shown again on rotate; an error view in
 * between) plays its entrance only the first time it is shown.
 */
export function entrancePlaysOnMount(input: { entrance: boolean; shownBefore: boolean }): boolean {
  return input.entrance && !input.shownBefore;
}

/**
 * The next state of a selectable tile's trigger, evaluated on every render.
 * A tile's icon plays only for a selection the person just made with a
 * press: the press "arms" the tile, and if the render that follows the press
 * shows `selected` turned on, the trigger bumps. The arm is one-shot: that
 * same render disarms whatever happened, so a press that selects nothing (a
 * navigation button, a list at its cap, a save that failed) cannot leave the
 * tile armed for a later restore or server refresh. A selection that arrives
 * any other way finds the tile unarmed and stays silent.
 *
 * So the parent must apply the selection in the press handler itself (the
 * same batch), optimistically if it then talks to the server — every tile
 * using this does.
 */
export function nextSelectTrigger(input: {
  trigger: number;
  armed: boolean;
  wasSelected: boolean;
  isSelected: boolean;
}): { trigger: number; armed: boolean } {
  if (input.wasSelected === input.isSelected) return { trigger: input.trigger, armed: false };
  const plays = input.armed && input.isSelected;
  return { trigger: plays ? input.trigger + 1 : input.trigger, armed: false };
}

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
  // Only the off → on edge moves. Staying selected (a re-render) and being
  // deselected do not. A tab icon is an SF Symbol.
  return iconTriggerMotion({
    platform: input.platform,
    reduceMotion: input.reduceMotion,
    effect: IconEffects.Bounce,
    glyph: IconGlyphs.SfSymbol,
    previous: input.wasSelected,
    current: input.isSelected,
  });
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

/**
 * The entrance (empty states, success art), in numbers. Its duration and
 * easing are the general fade: `motion.duration.base` and
 * `motion.easing.standard` (src/design/tokens.ts).
 */
export const ICON_APPEAR_MOTION = {
  /** Opacity the art starts from. */
  fromOpacity: 0,
  /** Scale the art starts from: barely smaller, so it settles rather than pops. */
  fromScale: 0.96,
} as const;
