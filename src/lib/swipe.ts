// =============================================================================
// Swipe rows: the one set of drag thresholds every swipeable row in the app
// uses (the project board's New rows, Saved talent), so a swipe takes the
// same distance everywhere. Touch deltas are physical (the native surface
// stays left to right, src/i18n/direction.ts); each row applies the reading
// direction itself.
// =============================================================================

export const BOARD_SWIPE = {
  /** Movement below this stays a tap or a scroll. */
  DRAG_SLOP: 12,
  /** A drag is horizontal when |dx| exceeds |dy| by this factor. */
  DIRECTION_RATIO: 1.5,
  /** A release past this distance commits the action. */
  COMMIT_DISTANCE: 96,
  /** A row that can't take a direction (a reviewer's reject) stretches at most this share of its width. */
  BLOCKED_MAX_FRACTION: 0.2,
} as const;

/** Whether a move is a clear sideways drag the row should take over. */
export function claimsSwipe(dx: number, dy: number): boolean {
  return Math.abs(dx) > BOARD_SWIPE.DRAG_SLOP && Math.abs(dx) > Math.abs(dy) * BOARD_SWIPE.DIRECTION_RATIO;
}
