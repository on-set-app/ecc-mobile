// =============================================================================
// Motion — whether the app's decorative motion runs (DESIGN.md, Motion).
// Pure: no React, no native modules.
// -----------------------------------------------------------------------------
// Decorative motion is the press ripple, the screen enter animation, the
// moving backgrounds and the lens gliding between tabs. It runs only when
// the system Reduce Motion setting is off AND the in-app Motion effects
// switch is on. Without it: still backgrounds, no ripple, no enter
// animation, the lens jumps. Feedback that needs no motion (the pressed
// fill) stays either way.
// =============================================================================

export interface MotionSettings {
  /** The system Reduce Motion setting. */
  readonly reduceMotion: boolean;
  /** The in-app Motion effects switch (src/store/motion-effects.ts). */
  readonly motionEffects: boolean;
}

export function motionAllowed(input: MotionSettings): boolean {
  return input.motionEffects && !input.reduceMotion;
}

/** Which Settings subtitle describes the switch's current effect. */
export const MotionEffectsStates = {
  On: 'on',
  /** The switch is on, but the system Reduce Motion setting holds motion back. */
  SystemReduced: 'systemReduced',
  Off: 'off',
} as const;

export type MotionEffectsState = (typeof MotionEffectsStates)[keyof typeof MotionEffectsStates];

export function motionEffectsState(input: MotionSettings): MotionEffectsState {
  if (!input.motionEffects) return MotionEffectsStates.Off;
  return input.reduceMotion ? MotionEffectsStates.SystemReduced : MotionEffectsStates.On;
}
