import { motion } from './tokens';

// =============================================================================
// Sheet motion (DESIGN.md, Sheets): how a sheet comes and goes. Pure: no
// React, no native modules (the hook is components/sheet-presence.ts).
// -----------------------------------------------------------------------------
// The dimmed scrim behind a sheet fades in and out; only the sheet itself
// slides up from below the screen's bottom edge and back down. With Reduce
// Motion nothing moves: the scrim and the sheet both fade, quickly.
// The Modal around them presents with no animation of its own and is taken
// down only once the sheet has left, so iOS reports its dismissal (FormSheet's
// onDismissed, ConfirmSheet's pending action) after the exit, not before.
// =============================================================================

export type Bezier = readonly [number, number, number, number];

export interface SheetMotionLeg {
  readonly duration: number;
  readonly easing: Bezier;
}

export interface SheetMotion {
  /** Whether the sheet slides (false: it fades with the scrim). */
  readonly slides: boolean;
  /** How far below its resting place the sheet starts and ends. */
  readonly offscreen: number;
  readonly enter: SheetMotionLeg;
  readonly exit: SheetMotionLeg;
}

export function sheetMotion({
  motionAllowed,
  windowHeight,
}: {
  motionAllowed: boolean;
  windowHeight: number;
}): SheetMotion {
  if (!motionAllowed) {
    const fade = { duration: motion.duration.fast, easing: motion.easing.standard };
    return { slides: false, offscreen: 0, enter: fade, exit: fade };
  }
  return {
    slides: true,
    // The whole window: a sheet is never taller, so it starts fully hidden.
    offscreen: Math.max(0, windowHeight),
    enter: { duration: motion.duration.slow, easing: motion.easing.emphasized },
    exit: { duration: motion.duration.base, easing: motion.easing.standard },
  };
}
