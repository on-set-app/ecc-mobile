import { LAYOUT_DIRECTIONS } from '../i18n/direction';
import {
  INTRO_SLIDES,
  introPageOffset,
  introPagePosition,
  introSlideIndexAt,
  introVisualOrder,
  isCompactWelcome,
  isLastIntroSlide,
  nextIntroSlideIndex,
  welcomePrimaryAction,
} from './intro-slides';

const { LTR, RTL } = LAYOUT_DIRECTIONS;
const COUNT = INTRO_SLIDES.length;
const WIDTH = 390;

describe('INTRO_SLIDES', () => {
  it('is the three photos in story order', () => {
    expect(INTRO_SLIDES.map((s) => s.key)).toEqual(['slide1', 'slide2', 'slide3']);
  });
});

describe('introVisualOrder', () => {
  it('runs left to right in English', () => {
    expect(introVisualOrder(COUNT, LTR)).toEqual([0, 1, 2]);
  });

  it('runs right to left in Arabic: slide 1 is the rightmost page', () => {
    expect(introVisualOrder(COUNT, RTL)).toEqual([2, 1, 0]);
  });
});

describe('introPagePosition', () => {
  it('is the slide index itself in English', () => {
    expect([0, 1, 2].map((i) => introPagePosition(i, COUNT, LTR))).toEqual([0, 1, 2]);
  });

  it('is mirrored in Arabic, so the pager opens on its last page', () => {
    expect([0, 1, 2].map((i) => introPagePosition(i, COUNT, RTL))).toEqual([2, 1, 0]);
  });

  it('clamps an out-of-range index', () => {
    expect(introPagePosition(9, COUNT, LTR)).toBe(2);
    expect(introPagePosition(-1, COUNT, RTL)).toBe(2);
  });
});

describe('introPageOffset', () => {
  it('is where the pager must start to show a slide, in English', () => {
    expect([0, 1, 2].map((i) => introPageOffset(i, COUNT, LTR, WIDTH))).toEqual([
      0,
      WIDTH,
      WIDTH * 2,
    ]);
  });

  it('starts on the last page for slide 1 in Arabic', () => {
    expect([0, 1, 2].map((i) => introPageOffset(i, COUNT, RTL, WIDTH))).toEqual([
      WIDTH * 2,
      WIDTH,
      0,
    ]);
  });

  it('keeps the same slide when the language flips', () => {
    for (let i = 0; i < COUNT; i += 1) {
      const reopened = introPageOffset(i, COUNT, RTL, WIDTH);
      expect(introSlideIndexAt(reopened, WIDTH, COUNT, RTL)).toBe(i);
    }
  });

  it('is 0 before the width is known', () => {
    expect(introPageOffset(0, COUNT, RTL, 0)).toBe(0);
  });
});

describe('introSlideIndexAt', () => {
  it('maps the scroll offset to the slide in English (swipe left = next)', () => {
    expect(introSlideIndexAt(0, WIDTH, COUNT, LTR)).toBe(0);
    expect(introSlideIndexAt(WIDTH, WIDTH, COUNT, LTR)).toBe(1);
    expect(introSlideIndexAt(WIDTH * 2, WIDTH, COUNT, LTR)).toBe(2);
  });

  it('maps it mirrored in Arabic (swipe right = next)', () => {
    expect(introSlideIndexAt(WIDTH * 2, WIDTH, COUNT, RTL)).toBe(0);
    expect(introSlideIndexAt(WIDTH, WIDTH, COUNT, RTL)).toBe(1);
    expect(introSlideIndexAt(0, WIDTH, COUNT, RTL)).toBe(2);
  });

  it('round-trips with introPagePosition in both directions', () => {
    for (const direction of [LTR, RTL]) {
      for (let i = 0; i < COUNT; i += 1) {
        const offset = introPagePosition(i, COUNT, direction) * WIDTH;
        expect(introSlideIndexAt(offset, WIDTH, COUNT, direction)).toBe(i);
      }
    }
  });

  it('snaps to the nearest page mid-swipe and clamps overscroll', () => {
    expect(introSlideIndexAt(WIDTH * 0.4, WIDTH, COUNT, LTR)).toBe(0);
    expect(introSlideIndexAt(WIDTH * 0.6, WIDTH, COUNT, LTR)).toBe(1);
    expect(introSlideIndexAt(-80, WIDTH, COUNT, LTR)).toBe(0);
    expect(introSlideIndexAt(WIDTH * 5, WIDTH, COUNT, LTR)).toBe(2);
    expect(introSlideIndexAt(WIDTH * 5, WIDTH, COUNT, RTL)).toBe(0);
  });

  it('stays on the first slide before the pager has a width', () => {
    expect(introSlideIndexAt(0, 0, COUNT, LTR)).toBe(0);
    expect(introSlideIndexAt(0, 0, COUNT, RTL)).toBe(0);
  });
});

describe('stepping', () => {
  it('advances one slide and stops at the last', () => {
    expect(nextIntroSlideIndex(0, COUNT)).toBe(1);
    expect(nextIntroSlideIndex(1, COUNT)).toBe(2);
    expect(nextIntroSlideIndex(2, COUNT)).toBe(2);
  });

  it('knows the last slide, where Get Started lives', () => {
    expect(isLastIntroSlide(0, COUNT)).toBe(false);
    expect(isLastIntroSlide(2, COUNT)).toBe(true);
  });
});

describe('the panel', () => {
  it('pages on with Continue, and Get started ends the slides', () => {
    expect([0, 1, 2].map((i) => welcomePrimaryAction(i, COUNT))).toEqual(['next', 'next', 'getStarted']);
  });

  it('takes the smaller title below the 690 pt breakpoint only', () => {
    expect(isCompactWelcome(667, 690)).toBe(true);
    expect(isCompactWelcome(690, 690)).toBe(false);
    expect(isCompactWelcome(844, 690)).toBe(false);
  });
});

describe('Continue through the slides, in both directions', () => {
  it.each([LTR, RTL])('%s: each Continue shows the next slide on its own page', (direction) => {
    let index = 0;
    const seen: number[] = [index];
    while (welcomePrimaryAction(index, COUNT) === 'next') {
      index = nextIntroSlideIndex(index, COUNT);
      const offset = introPageOffset(index, COUNT, direction, WIDTH);
      expect(introSlideIndexAt(offset, WIDTH, COUNT, direction)).toBe(index);
      seen.push(index);
    }
    expect(seen).toEqual([0, 1, 2]);
  });

  it('in Arabic slide 1 is the rightmost page, so a swipe to the right brings slide 2', () => {
    expect(introPageOffset(0, COUNT, RTL, WIDTH)).toBe(2 * WIDTH);
    expect(introPageOffset(1, COUNT, RTL, WIDTH)).toBeLessThan(introPageOffset(0, COUNT, RTL, WIDTH));
  });
});
