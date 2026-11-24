import {
  REEL_DRAG_MODES,
  REEL_GESTURE,
  REEL_RELEASE,
  beginDrag,
  claimsDrag,
  dismissBackdropOpacity,
  trackDrag,
  dismissDragOffset,
  dragModeFor,
  isVerticalDrag,
  pageDragOffset,
  releaseOutcome,
  type ReleaseInput,
} from './reel-gestures';

const PAGE = 800;

describe('drag tracking', () => {
  it('measures the distance from where the finger went down', () => {
    const track = trackDrag(beginDrag({ x: 100, y: 400, t: 0 }), { x: 104, y: 330, t: 50 });
    expect(track.dx).toBe(4);
    expect(track.dy).toBe(-70);
  });

  it('reports the vertical speed of the latest movement in points per ms', () => {
    let track = beginDrag({ x: 0, y: 0, t: 0 });
    track = trackDrag(track, { x: 0, y: 10, t: 10 });
    track = trackDrag(track, { x: 0, y: 30, t: 20 });
    expect(track.vy).toBe(2);
  });

  it('keeps the previous speed when two samples share a timestamp', () => {
    let track = beginDrag({ x: 0, y: 0, t: 0 });
    track = trackDrag(track, { x: 0, y: 10, t: 10 });
    track = trackDrag(track, { x: 0, y: 12, t: 10 });
    expect(track.vy).toBe(1);
    expect(track.dy).toBe(12);
  });

  it('starts at rest', () => {
    const track = beginDrag({ x: 5, y: 5, t: 0 });
    expect([track.dx, track.dy, track.vy]).toEqual([0, 0, 0]);
  });

  it('never mutates the previous track', () => {
    const start = beginDrag({ x: 0, y: 0, t: 0 });
    trackDrag(start, { x: 0, y: 50, t: 10 });
    expect(start.dy).toBe(0);
  });
});

describe('isVerticalDrag', () => {
  it('ignores movement inside the slop, so taps stay taps', () => {
    expect(isVerticalDrag(0, REEL_GESTURE.DRAG_SLOP - 1)).toBe(false);
  });

  it('claims a clearly vertical drag in either direction', () => {
    expect(isVerticalDrag(2, 24)).toBe(true);
    expect(isVerticalDrag(-3, -30)).toBe(true);
  });

  it('leaves a sideways or diagonal drag to the horizontal pager and the scrubber', () => {
    expect(isVerticalDrag(30, 12)).toBe(false);
    expect(isVerticalDrag(20, 20)).toBe(false);
  });
});

describe('claimsDrag', () => {
  it('claims any clearly vertical drag in a pager that pages', () => {
    expect(claimsDrag(0, -30, 0, false)).toBe(true);
    expect(claimsDrag(0, 30, 2, false)).toBe(true);
  });

  it('claims only the pull down to dismiss when there is nothing to page', () => {
    expect(claimsDrag(0, 30, 0, true)).toBe(true);
    expect(claimsDrag(0, -30, 0, true)).toBe(false);
  });

  it('never claims a sideways drag', () => {
    expect(claimsDrag(40, 12, 0, true)).toBe(false);
  });
});

describe('dragModeFor', () => {
  it('pulling down on the first item dismisses', () => {
    expect(dragModeFor(15, 0)).toBe(REEL_DRAG_MODES.DISMISS);
  });

  it('pulling down on a later item pages back', () => {
    expect(dragModeFor(15, 2)).toBe(REEL_DRAG_MODES.PAGE);
  });

  it('pushing up always pages', () => {
    expect(dragModeFor(-15, 0)).toBe(REEL_DRAG_MODES.PAGE);
  });
});

describe('pageDragOffset', () => {
  it('follows the finger between items', () => {
    expect(pageDragOffset(-120, 1, 3)).toBe(-120);
    expect(pageDragOffset(120, 1, 3)).toBe(120);
  });

  it('resists past the last item', () => {
    expect(pageDragOffset(-100, 2, 3)).toBe(-100 * REEL_GESTURE.EDGE_RESISTANCE);
  });

  it('resists both ways when there is a single item', () => {
    expect(pageDragOffset(-100, 0, 1)).toBe(-100 * REEL_GESTURE.EDGE_RESISTANCE);
  });
});

describe('dismissDragOffset', () => {
  it('follows the finger down and never lifts above the start', () => {
    expect(dismissDragOffset(90)).toBe(90);
    expect(dismissDragOffset(-40)).toBe(0);
  });
});

describe('dismissBackdropOpacity', () => {
  it('starts opaque and thins as the item is pulled down', () => {
    expect(dismissBackdropOpacity(0, PAGE)).toBe(1);
    expect(dismissBackdropOpacity(PAGE * 0.25, PAGE)).toBeLessThan(1);
  });

  it('never goes below the floor', () => {
    expect(dismissBackdropOpacity(PAGE * 4, PAGE)).toBe(REEL_GESTURE.DISMISS_BACKDROP_FLOOR);
  });

  it('stays opaque before the page is measured', () => {
    expect(dismissBackdropOpacity(100, 0)).toBe(1);
  });
});

describe('releaseOutcome — paging', () => {
  const base: ReleaseInput = {
    mode: REEL_DRAG_MODES.PAGE,
    dy: 0,
    vy: 0,
    index: 1,
    count: 3,
    pageHeight: PAGE,
  };
  const pageDistance = PAGE * REEL_GESTURE.PAGE_DISTANCE_FRACTION;

  it('pages forward past the distance threshold', () => {
    expect(releaseOutcome({ ...base, dy: -pageDistance })).toBe(REEL_RELEASE.NEXT);
  });

  it('pages back past the distance threshold', () => {
    expect(releaseOutcome({ ...base, dy: pageDistance })).toBe(REEL_RELEASE.PREVIOUS);
  });

  it('pages on a short fling', () => {
    expect(releaseOutcome({ ...base, dy: -30, vy: -REEL_GESTURE.FLING_VELOCITY })).toBe(
      REEL_RELEASE.NEXT,
    );
  });

  it('stays on a short, slow drag', () => {
    expect(releaseOutcome({ ...base, dy: -(pageDistance - 1), vy: -0.1 })).toBe(
      REEL_RELEASE.STAY,
    );
  });

  it('stays when the finger flicks back against the drag', () => {
    expect(
      releaseOutcome({ ...base, dy: -pageDistance, vy: REEL_GESTURE.FLING_VELOCITY }),
    ).toBe(REEL_RELEASE.STAY);
  });

  it('never pages past the last item', () => {
    expect(releaseOutcome({ ...base, index: 2, dy: -PAGE })).toBe(REEL_RELEASE.STAY);
  });

  it('never pages before the first item', () => {
    expect(releaseOutcome({ ...base, index: 0, dy: PAGE })).toBe(REEL_RELEASE.STAY);
  });
});

describe('releaseOutcome — dismissing', () => {
  const base: ReleaseInput = {
    mode: REEL_DRAG_MODES.DISMISS,
    dy: 0,
    vy: 0,
    index: 0,
    count: 1,
    pageHeight: PAGE,
  };

  it('dismisses past the distance threshold', () => {
    expect(releaseOutcome({ ...base, dy: REEL_GESTURE.DISMISS_DISTANCE })).toBe(
      REEL_RELEASE.DISMISS,
    );
  });

  it('dismisses on a downward fling', () => {
    expect(releaseOutcome({ ...base, dy: 20, vy: REEL_GESTURE.DISMISS_VELOCITY })).toBe(
      REEL_RELEASE.DISMISS,
    );
  });

  it('springs back on a short pull', () => {
    expect(releaseOutcome({ ...base, dy: REEL_GESTURE.DISMISS_DISTANCE - 1, vy: 0.2 })).toBe(
      REEL_RELEASE.STAY,
    );
  });

  it('springs back when pulled down and then pushed back up', () => {
    expect(releaseOutcome({ ...base, dy: -10, vy: REEL_GESTURE.DISMISS_VELOCITY })).toBe(
      REEL_RELEASE.STAY,
    );
  });
});
