// =============================================================================
// Page illustration sizing (production round 2, decision 11).
// -----------------------------------------------------------------------------
// The small Between takes scene above a page title is decoration, so it gives
// way first: it shrinks on small screens and disappears when the copy needs the
// room (accessibility text sizes, short or landscape windows). Kept free of
// React Native imports so the rules are unit-tested under plain Node.
// =============================================================================

import { space } from '../tokens';

/**
 * The one spacing rule for page art: the gap between the illustration and the
 * title (or first content element) it sits above, on every page. Applied by
 * WithPageIllustration; screens never add their own margin around the art.
 */
export const PAGE_ILLUSTRATION_TITLE_GAP = space[3];

/** Default edge of the square artwork, in points. */
export const PAGE_ILLUSTRATION_SIZE = 88;
/** Edge on small screens or at enlarged text, for the default size. */
export const PAGE_ILLUSTRATION_COMPACT_SIZE = 72;
/** Compact sizing scales a custom size by the same ratio as the default. */
export const PAGE_ILLUSTRATION_COMPACT_RATIO = PAGE_ILLUSTRATION_COMPACT_SIZE / PAGE_ILLUSTRATION_SIZE;

/** Same accessibility cut-off as StateIllustration: from here the art is hidden. */
export const PAGE_ILLUSTRATION_HIDDEN_FONT_SCALE = 1.6;
/** Above this font scale (but below the cut-off) the art is compact. */
export const PAGE_ILLUSTRATION_COMPACT_FONT_SCALE = 1.2;
/** Windows shorter than this hide the art (split screen, landscape phones). */
export const PAGE_ILLUSTRATION_MIN_WINDOW_HEIGHT = 500;
/** Narrow phones (iPhone SE / mini class) get the compact size. */
export const PAGE_ILLUSTRATION_COMPACT_MAX_WIDTH = 360;
/** Short phones (iPhone SE class) get the compact size. */
export const PAGE_ILLUSTRATION_COMPACT_MAX_HEIGHT = 700;

export interface PageIllustrationWindow {
  width: number;
  height: number;
  fontScale: number;
}

function isLandscape({ width, height }: PageIllustrationWindow): boolean {
  return width > height;
}

function isCompact({ width, height, fontScale }: PageIllustrationWindow): boolean {
  return (
    width < PAGE_ILLUSTRATION_COMPACT_MAX_WIDTH ||
    height < PAGE_ILLUSTRATION_COMPACT_MAX_HEIGHT ||
    fontScale > PAGE_ILLUSTRATION_COMPACT_FONT_SCALE
  );
}

/**
 * The edge, in points, to draw a page illustration at, or null when it should
 * not render at all. `requested` is the caller's size (default 88).
 */
export function resolvePageIllustrationSize(
  window: PageIllustrationWindow,
  requested: number = PAGE_ILLUSTRATION_SIZE,
): number | null {
  if (window.fontScale >= PAGE_ILLUSTRATION_HIDDEN_FONT_SCALE) return null;
  if (window.height < PAGE_ILLUSTRATION_MIN_WINDOW_HEIGHT || isLandscape(window)) return null;

  const base = Number.isFinite(requested) && requested > 0 ? requested : PAGE_ILLUSTRATION_SIZE;
  return isCompact(window) ? Math.round(base * PAGE_ILLUSTRATION_COMPACT_RATIO) : base;
}
