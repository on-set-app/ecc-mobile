// =============================================================================
// A guard for a button that leaves the screen (Welcome's Skip, Get started,
// Sign in).
// -----------------------------------------------------------------------------
// A push takes a frame or two to cover the screen, so a fast double tap must
// not open two screens. The guard used to be released only when the screen
// had focus again, so a push that never happened left the buttons dead
// until a restart. Now a tap is refused only while the last one is recent
// (LEAVE_GUARD_MS) and the screen has not had focus back; after that a tap
// goes through again, and a push that throws releases it at once.
// =============================================================================

/** How long a second tap is taken as part of the first. */
export const LEAVE_GUARD_MS = 1000;

export interface LeaveGuard {
  /** True when this tap may leave; false while the last one is still in flight. */
  tryStart(): boolean;
  /** The screen has focus again, or the push failed: the next tap goes through. */
  release(): void;
}

export function createLeaveGuard(now: () => number = Date.now, windowMs: number = LEAVE_GUARD_MS): LeaveGuard {
  let startedAt: number | null = null;
  return {
    tryStart() {
      const at = now();
      if (startedAt !== null && at - startedAt < windowMs) return false;
      startedAt = at;
      return true;
    },
    release() {
      startedAt = null;
    },
  };
}
