import { claimsHeroSwipe, HERO_SWIPE, heroSwipeTarget } from './hero-swipe';

describe('claimsHeroSwipe', () => {
  test('a clear sideways drag claims the gesture', () => {
    expect(claimsHeroSwipe({ dx: 20, dy: 4 }, 3)).toBe(true);
    expect(claimsHeroSwipe({ dx: -20, dy: -4 }, 3)).toBe(true);
  });

  test('a tap, a vertical drag or a diagonal one does not', () => {
    expect(claimsHeroSwipe({ dx: HERO_SWIPE.slop, dy: 0 }, 3)).toBe(false);
    expect(claimsHeroSwipe({ dx: 4, dy: 30 }, 3)).toBe(false);
    expect(claimsHeroSwipe({ dx: 20, dy: 18 }, 3)).toBe(false);
  });

  test('never with a single photo', () => {
    expect(claimsHeroSwipe({ dx: 80, dy: 0 }, 1)).toBe(false);
    expect(claimsHeroSwipe({ dx: 80, dy: 0 }, 0)).toBe(false);
  });
});

describe('heroSwipeTarget', () => {
  const base = { vx: 0, rtl: false, index: 1, count: 4 };

  test('LTR: a leftward swipe goes forward, a rightward one back', () => {
    expect(heroSwipeTarget({ ...base, dx: -60 })).toBe(2);
    expect(heroSwipeTarget({ ...base, dx: 60 })).toBe(0);
  });

  test('RTL: a rightward swipe goes forward, a leftward one back', () => {
    expect(heroSwipeTarget({ ...base, rtl: true, dx: 60 })).toBe(2);
    expect(heroSwipeTarget({ ...base, rtl: true, dx: -60 })).toBe(0);
  });

  test('a short slow drag stays; a short fast flick pages', () => {
    expect(heroSwipeTarget({ ...base, dx: -20, vx: -0.1 })).toBe(1);
    expect(heroSwipeTarget({ ...base, dx: -20, vx: -0.6 })).toBe(2);
    // A flick inside the slop is a tap, not a swipe.
    expect(heroSwipeTarget({ ...base, dx: -5, vx: -1 })).toBe(1);
  });

  test('stops at both ends', () => {
    expect(heroSwipeTarget({ ...base, index: 3, dx: -80 })).toBe(3);
    expect(heroSwipeTarget({ ...base, index: 0, dx: 80 })).toBe(0);
  });

  test('an index past a shrunken list is clamped first', () => {
    expect(heroSwipeTarget({ ...base, index: 9, count: 2, dx: 0 })).toBe(1);
    expect(heroSwipeTarget({ ...base, index: 9, count: 2, dx: 80 })).toBe(0);
  });

  test('one photo never pages', () => {
    expect(heroSwipeTarget({ ...base, index: 0, count: 1, dx: -80 })).toBe(0);
  });
});
