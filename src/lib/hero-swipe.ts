import { stepPhotoIndex } from './profile-view-model';

// =============================================================================
// Hero swipe — when a drag over the profile photo pages, and to which photo.
// Pure, so the gesture rules are tested apart from the responder.
// -----------------------------------------------------------------------------
// A drag claims the gesture once it moves sideways past the slop and is
// clearly more horizontal than vertical (a vertical drag stays the page's
// scroll). On release it pages when it travelled far enough OR was flicked
// fast enough. Forward is toward the reading end: a leftward swipe in LTR,
// a rightward one in RTL. The pager stops at the ends; it never wraps.
// =============================================================================

export const HERO_SWIPE = {
  /** Sideways travel (pt) before the drag can claim the gesture. */
  slop: 10,
  /** How much more horizontal than vertical the drag must be. */
  axisRatio: 1.5,
  /** Travel (pt) that pages on release. */
  distance: 40,
  /** Release speed (pt/ms) that pages even for a short flick. */
  velocity: 0.3,
} as const;

export interface SwipeMove {
  readonly dx: number;
  readonly dy: number;
}

/** True when the drag should take the gesture from the photo's tap. */
export function claimsHeroSwipe(move: SwipeMove, count: number): boolean {
  if (count <= 1) return false;
  const ax = Math.abs(move.dx);
  return ax > HERO_SWIPE.slop && ax > Math.abs(move.dy) * HERO_SWIPE.axisRatio;
}

export interface SwipeRelease {
  readonly dx: number;
  readonly vx: number;
  readonly rtl: boolean;
  readonly index: number;
  readonly count: number;
}

/** The photo index after the release (the same index when it does not page). */
export function heroSwipeTarget({ dx, vx, rtl, index, count }: SwipeRelease): number {
  const current = stepPhotoIndex(index, 0, count);
  if (count <= 1) return current;
  const far = Math.abs(dx) >= HERO_SWIPE.distance;
  const flick = Math.abs(vx) >= HERO_SWIPE.velocity && Math.abs(dx) > HERO_SWIPE.slop;
  if (!far && !flick) return current;
  const forward = rtl ? dx > 0 : dx < 0;
  return stepPhotoIndex(current, forward ? 1 : -1, count);
}
