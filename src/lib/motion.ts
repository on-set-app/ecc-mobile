// =============================================================================
// Motion — whether the app's decorative motion runs (DESIGN.md, Motion).
// Pure: no React, no native modules.
// -----------------------------------------------------------------------------
// Decorative motion is the press ripple, the screen enter animation, the
// moving backgrounds. It follows only the phone's system Reduce Motion
// setting: with it on, backgrounds stand still and there is no ripple or
// enter animation. Feedback that
// needs no motion (the pressed fill) stays either way. There is no in-app
// switch (an old build's stored one is cleared at start: legacy-motion-effects.ts).
// =============================================================================

export interface MotionSettings {
  /** The system Reduce Motion setting. */
  readonly reduceMotion: boolean;
}

export function motionAllowed(input: MotionSettings): boolean {
  return !input.reduceMotion;
}
