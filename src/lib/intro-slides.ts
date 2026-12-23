import { isRtlDirection, type LayoutDirection } from '../i18n/direction';

// =============================================================================
// Intro photo screens — slide order and paging maths (round 4, E1).
// -----------------------------------------------------------------------------
// The pager itself is always laid out left to right, so a scroll offset means
// the same thing on every platform and in both languages. Direction is applied
// here instead: in Arabic the slides are handed to the pager mirrored, so
// slide 1 is the rightmost page, the pager opens on it, and swiping toward
// the right brings the next slide — the way an Arabic reader pages.
// =============================================================================

export const INTRO_SLIDES = [
  { key: 'slide1' },
  { key: 'slide2' },
  { key: 'slide3' },
] as const satisfies readonly { key: string }[];

export type IntroSlideKey = (typeof INTRO_SLIDES)[number]['key'];

function clampIndex(index: number, count: number): number {
  return Math.min(Math.max(index, 0), Math.max(count - 1, 0));
}

/** Slide indices in the order the pager lays its pages out, left to right. */
export function introVisualOrder(count: number, direction: LayoutDirection): number[] {
  const order = Array.from({ length: count }, (_, i) => i);
  return isRtlDirection(direction) ? order.reverse() : order;
}

/** The page (0 = leftmost) that shows slide `index`. */
export function introPagePosition(
  index: number,
  count: number,
  direction: LayoutDirection,
): number {
  const clamped = clampIndex(index, count);
  return isRtlDirection(direction) ? count - 1 - clamped : clamped;
}

/**
 * The horizontal scroll offset that shows slide `index`. The pager is given
 * it as its starting offset, so the first frame is already the right page:
 * in Arabic slide 1 is the last page, and a scroll deferred until after
 * layout would show slide 3 first.
 */
export function introPageOffset(
  index: number,
  count: number,
  direction: LayoutDirection,
  pageWidth: number,
): number {
  return introPagePosition(index, count, direction) * Math.max(pageWidth, 0);
}

/** The slide nearest a horizontal scroll offset. */
export function introSlideIndexAt(
  offsetX: number,
  pageWidth: number,
  count: number,
  direction: LayoutDirection,
): number {
  if (pageWidth <= 0) return 0;
  const page = clampIndex(Math.round(offsetX / pageWidth), count);
  return isRtlDirection(direction) ? count - 1 - page : page;
}

export function nextIntroSlideIndex(index: number, count: number): number {
  return clampIndex(index + 1, count);
}

export function isLastIntroSlide(index: number, count: number): boolean {
  return index >= count - 1;
}

/**
 * What the panel's primary button does on slide `index`: Continue pages on;
 * on the last slide it is Get started, which opens Create account.
 */
export function welcomePrimaryAction(index: number, count: number): 'next' | 'getStarted' {
  return isLastIntroSlide(index, count) ? 'getStarted' : 'next';
}

/** A short window (the design's 690 pt breakpoint): the smaller title and panel padding. */
export function isCompactWelcome(windowHeight: number, compactHeight: number): boolean {
  return windowHeight < compactHeight;
}
