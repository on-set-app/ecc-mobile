// =============================================================================
// sheet-drag — the arithmetic of pulling a sheet down by its grabber
// (DESIGN.md, Sheets). Pure: no React, no native modules.
// -----------------------------------------------------------------------------
// A sheet follows the finger down from its top strip (the grabber and the
// bar); let go far enough or fast enough and it is dismissed, as Cancel
// would; otherwise it settles back. Pulled up, it barely moves.
// =============================================================================

/** The strip at the top of a sheet a drag may start from: the grabber and the bar, in dp. */
export const SHEET_DRAG_ZONE = 72;
/** Movement before a drag takes the touch from a button, in dp. */
export const SHEET_DRAG_SLOP = 8;
/** Pulled this far down, a released sheet is dismissed, in dp. */
export const SHEET_DISMISS_DISTANCE = 96;
/** Flicked down this fast (dp per ms), a released sheet is dismissed whatever the distance. */
export const SHEET_DISMISS_VELOCITY = 0.9;
/** Pulled up, the sheet moves this fraction of the finger's travel. */
const UPWARD_RESISTANCE = 0.15;

export interface SheetDragStart {
  /** Where the touch began, measured down from the sheet's top edge. */
  readonly startY: number;
  readonly dx: number;
  readonly dy: number;
}

/** Whether a moving touch is a pull on the sheet (mostly vertical, from the top strip). */
export function claimsSheetDrag({ startY, dx, dy }: SheetDragStart): boolean {
  if (startY < 0 || startY > SHEET_DRAG_ZONE) return false;
  return Math.abs(dy) > SHEET_DRAG_SLOP && Math.abs(dy) > Math.abs(dx);
}

/** How far the sheet sits from its rest while the finger is at `dy`. */
export function sheetDragOffset(dy: number): number {
  return dy >= 0 ? dy : dy * UPWARD_RESISTANCE;
}

/** Whether a sheet let go at `dy`, moving at `vy`, is dismissed. */
export function sheetDragDismisses(dy: number, vy: number): boolean {
  if (dy <= 0) return false;
  return dy >= SHEET_DISMISS_DISTANCE || vy >= SHEET_DISMISS_VELOCITY;
}
