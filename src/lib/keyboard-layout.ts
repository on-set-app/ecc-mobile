// =============================================================================
// keyboard-layout — the pure arithmetic behind KeyboardAvoider.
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
 * `keyboardVerticalOffset` for React Native's KeyboardAvoidingView.
 *
 * KAV compares its own frame (relative to its PARENT) with the keyboard's
 * top edge (relative to the SCREEN). The offset it needs is therefore the
 * parent's distance from the top of the window — which KeyboardAvoider
 * measures instead of hard-coding (the old magic `80`). Negative or
 * non-finite measurements (unmounted view, first frame) clamp to 0.
 */
export function keyboardOffsetFromWindowTop(windowY: number | undefined): number {
  if (windowY === undefined || !Number.isFinite(windowY) || windowY < 0) return 0;
  return Math.round(windowY);
}
