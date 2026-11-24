// =============================================================================
// Reel viewer gestures (production round 2, W6).
// -----------------------------------------------------------------------------
// One vertical drag owns both paging and dismissing, so the two never fight:
//
//   push up            → next item (resists past the last one)
//   pull down, item>0  → previous item
//   pull down, item 0  → dismiss: the item follows the finger and the dark
//                        backdrop thins, revealing the screen underneath
//
// The mode is fixed when the drag is claimed; a dismiss pull that comes back
// up just springs home. Distances are points, velocities are points per ms
// (PanResponder's `vy`). Pure, so the thresholds are unit-tested.
// =============================================================================

export const REEL_GESTURE = {
  /** Movement below this stays a tap. */
  DRAG_SLOP: 10,
  /** A drag is vertical when |dy| exceeds |dx| by this factor. */
  DIRECTION_RATIO: 1.2,
  /** Share of the page height a slow drag must cover to change page. */
  PAGE_DISTANCE_FRACTION: 0.2,
  /** A flick at least this fast changes page whatever the distance. */
  FLING_VELOCITY: 0.5,
  /** A slow pull down this far dismisses. */
  DISMISS_DISTANCE: 120,
  /** A downward flick at least this fast dismisses. */
  DISMISS_VELOCITY: 0.8,
  /** Drag beyond the first or last item moves at this share of the finger. */
  EDGE_RESISTANCE: 0.35,
  /** Pulling the backdrop to transparent takes this share of the page. */
  DISMISS_FADE_FRACTION: 0.6,
  /** The backdrop never thins below this while the finger is still down. */
  DISMISS_BACKDROP_FLOOR: 0.25,
} as const;

export const REEL_DRAG_MODES = {
  PAGE: 'page',
  DISMISS: 'dismiss',
} as const satisfies Record<string, string>;

export type ReelDragMode = (typeof REEL_DRAG_MODES)[keyof typeof REEL_DRAG_MODES];

export const REEL_RELEASE = {
  NEXT: 'next',
  PREVIOUS: 'previous',
  DISMISS: 'dismiss',
  STAY: 'stay',
} as const satisfies Record<string, string>;

export type ReelReleaseOutcome = (typeof REEL_RELEASE)[keyof typeof REEL_RELEASE];

// -----------------------------------------------------------------------------
// Drag tracking from raw responder events (pageX/pageY + the event's own
// timestamp in ms), so the viewer does not need PanResponder's gesture state.
// -----------------------------------------------------------------------------

export interface DragSample {
  readonly x: number;
  readonly y: number;
  /** Event timestamp, ms. */
  readonly t: number;
}

export interface DragTrack {
  readonly start: DragSample;
  readonly last: DragSample;
  readonly dx: number;
  readonly dy: number;
  /** Vertical speed of the latest movement, points per ms. */
  readonly vy: number;
}

export function beginDrag(sample: DragSample): DragTrack {
  return { start: sample, last: sample, dx: 0, dy: 0, vy: 0 };
}

export function trackDrag(track: DragTrack, sample: DragSample): DragTrack {
  const elapsed = sample.t - track.last.t;
  return {
    start: track.start,
    last: sample,
    dx: sample.x - track.start.x,
    dy: sample.y - track.start.y,
    vy: elapsed > 0 ? (sample.y - track.last.y) / elapsed : track.vy,
  };
}

/** Claim the drag only when it is clearly vertical, so taps and sideways swipes pass through. */
export function isVerticalDrag(dx: number, dy: number): boolean {
  return Math.abs(dy) >= REEL_GESTURE.DRAG_SLOP && Math.abs(dy) > Math.abs(dx) * REEL_GESTURE.DIRECTION_RATIO;
}

/**
 * Whether the viewer takes a drag. A viewer with nothing to page vertically
 * (`dismissOnly`, e.g. the horizontal gallery pager) takes only the pull
 * down to dismiss and leaves every other drag alone.
 */
export function claimsDrag(dx: number, dy: number, index: number, dismissOnly: boolean): boolean {
  if (!isVerticalDrag(dx, dy)) return false;
  return !dismissOnly || dragModeFor(dy, index) === REEL_DRAG_MODES.DISMISS;
}

/** What a drag does, decided by its first direction and the current item. */
export function dragModeFor(dy: number, index: number): ReelDragMode {
  return dy > 0 && index === 0 ? REEL_DRAG_MODES.DISMISS : REEL_DRAG_MODES.PAGE;
}

/** Page offset for a paging drag: 1:1 between items, resisted past either end. */
export function pageDragOffset(dy: number, index: number, count: number): number {
  const pastStart = dy > 0 && index <= 0;
  const pastEnd = dy < 0 && index >= count - 1;
  return pastStart || pastEnd ? dy * REEL_GESTURE.EDGE_RESISTANCE : dy;
}

/** Offset for a dismiss drag: follows the finger down, never lifts above the start. */
export function dismissDragOffset(dy: number): number {
  return Math.max(0, dy);
}

/** Backdrop opacity while pulling down to dismiss. */
export function dismissBackdropOpacity(dy: number, pageHeight: number): number {
  if (!(pageHeight > 0)) return 1;
  const progress = Math.min(1, Math.max(0, dy) / (pageHeight * REEL_GESTURE.DISMISS_FADE_FRACTION));
  return Math.max(REEL_GESTURE.DISMISS_BACKDROP_FLOOR, 1 - progress);
}

export interface ReleaseInput {
  readonly mode: ReelDragMode;
  readonly dy: number;
  readonly vy: number;
  readonly index: number;
  readonly count: number;
  readonly pageHeight: number;
}

/** Where the viewer goes when the finger lifts. */
export function releaseOutcome({
  mode,
  dy,
  vy,
  index,
  count,
  pageHeight,
}: ReleaseInput): ReelReleaseOutcome {
  if (mode === REEL_DRAG_MODES.DISMISS) {
    const pulledDown = dy > 0 && vy > -REEL_GESTURE.FLING_VELOCITY;
    const farEnough = dy >= REEL_GESTURE.DISMISS_DISTANCE;
    const flicked = vy >= REEL_GESTURE.DISMISS_VELOCITY;
    return pulledDown && (farEnough || flicked) ? REEL_RELEASE.DISMISS : REEL_RELEASE.STAY;
  }

  const distance = pageHeight * REEL_GESTURE.PAGE_DISTANCE_FRACTION;
  const towardNext =
    dy < 0 && vy < REEL_GESTURE.FLING_VELOCITY && (dy <= -distance || vy <= -REEL_GESTURE.FLING_VELOCITY);
  const towardPrevious =
    dy > 0 && vy > -REEL_GESTURE.FLING_VELOCITY && (dy >= distance || vy >= REEL_GESTURE.FLING_VELOCITY);

  if (towardNext && index < count - 1) return REEL_RELEASE.NEXT;
  if (towardPrevious && index > 0) return REEL_RELEASE.PREVIOUS;
  return REEL_RELEASE.STAY;
}
