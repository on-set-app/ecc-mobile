import { LAYOUT_DIRECTIONS } from '../i18n/direction';
import {
  INTRO_SLIDES,
  introPagePosition,
  introSlideIndexAt,
  introVisualOrder,
  isLastIntroSlide,
  nextIntroSlideIndex,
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
