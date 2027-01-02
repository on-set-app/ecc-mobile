// =============================================================================
// keyboard-layout — the pure arithmetic behind KeyboardAvoider and
// KeyboardScrollView.
// -----------------------------------------------------------------------------
// Kept free of React Native imports so it is unit-testable under the plain
// ts-jest runner. The component (src/design/components/KeyboardAvoider.tsx)
// supplies the measured numbers.
// =============================================================================

/** Minimum breathing room under a sheet's footer, in dp. */
export const SHEET_MIN_BOTTOM_GAP = 12;

/**
 * Bottom padding for a bottom sheet.
 *
 * Keyboard closed: the home-indicator / gesture-bar inset, never less than
 * the minimum gap. Keyboard open: the keyboard already covers that inset, so
 * padding by it again would leave a dead band between the CTA and the keys —
 * collapse to the minimum gap.
 */
export function sheetBottomPadding(
  safeAreaBottom: number,
  keyboardVisible: boolean,
  minGap: number = SHEET_MIN_BOTTOM_GAP,
): number {
  if (keyboardVisible) return minGap;
  return Math.max(safeAreaBottom, minGap);
}

/**
 * The gap between a floating sheet and the screen's edges (and the top of
 * the keyboard), in dp: the sheet stands off the sides and the bottom, as
 * the iOS 26 sheet does (DESIGN.md, Sheets).
 */
export const SHEET_FLOAT_INSET = 8;

/**
 * Bottom padding inside a floating sheet. The sheet already stands
 * SHEET_FLOAT_INSET off the bottom edge, so only the rest of the
 * home-indicator inset is padded inside it; with the keyboard open the sheet
 * floats above the keys and keeps the minimum gap.
 */
export function floatingSheetBottomPadding(
  safeAreaBottom: number,
  keyboardVisible: boolean,
  inset: number = SHEET_FLOAT_INSET,
): number {
  return sheetBottomPadding(Math.max(safeAreaBottom - inset, 0), keyboardVisible);
}

/** Room kept between the focused field and the keyboard (or the bar on it), in dp. */
export const FIELD_REVEAL_MARGIN = 24;

/** How long the visible area holds still before the focused field is revealed, in ms. */
export const FIELD_REVEAL_SETTLE_MS = 60;

export interface RevealInput {
  /** The focused field's top, in the scroll content's coordinates. */
  readonly fieldTop: number;
  readonly fieldHeight: number;
  /** The current scroll offset. */
  readonly scrollY: number;
  /** The scroll view's visible height (already shrunk above the keyboard). */
  readonly viewportHeight: number;
  /** Room to keep above and below the field. */
  readonly margin: number;
  /**
   * The top of the viewport a clear navigation bar covers (iOS 26+: the
   * scroll view runs beneath it and its content is inset by it). 0 by
   * default: nothing covers the viewport.
   */
  readonly topInset?: number;
}

/**
 * The scroll offset that brings the focused field into view with `margin`
 * room around it, or null when it is already in view (never scroll a field
 * that can be seen: that is the jumpy form).
 *
 * Below the visible area, the field's bottom lands `margin` above the
 * viewport's bottom edge (the keyboard, or the bar riding on it). Above it,
 * the field's top lands `margin` under the viewport's top. A field taller
 * than the viewport (a long multiline note) shows its bottom, where the
 * caret is while typing. Offsets never go above the content's top (0, or
 * -topInset where a clear bar covers the top of the viewport and the
 * content is inset by it).
 */
export function revealScrollOffset({
  fieldTop,
  fieldHeight,
  scrollY,
  viewportHeight,
  margin,
  topInset = 0,
}: RevealInput): number | null {
  if (![fieldTop, fieldHeight, scrollY, viewportHeight, margin, topInset].every(Number.isFinite)) return null;
  if (viewportHeight <= 0) return null;
  const top = Math.max(0, topInset);
  // The content's top: 0, or above it by the bar's height (never -0).
  const floor = top > 0 ? -top : 0;
  const fieldBottom = fieldTop + fieldHeight;
  const visibleTop = scrollY + top + margin;
  const visibleBottom = scrollY + viewportHeight - margin;
  if (fieldBottom > visibleBottom) {
    return Math.max(floor, Math.round(fieldBottom + margin - viewportHeight));
  }
  if (fieldTop < visibleTop) {
    return Math.max(floor, Math.round(fieldTop - top - margin));
  }
  return null;
}
