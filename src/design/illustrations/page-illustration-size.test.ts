import { space } from '../tokens';
import {
  PAGE_ILLUSTRATION_COMPACT_SIZE,
  PAGE_ILLUSTRATION_SIZE,
  PAGE_ILLUSTRATION_TITLE_GAP,
  resolvePageIllustrationSize,
} from './page-illustration-size';

// A regular modern phone in portrait at default text size.
const PHONE = { width: 393, height: 852, fontScale: 1 };

describe('resolvePageIllustrationSize', () => {
  it('draws the default 88pt art on a regular phone', () => {
    expect(resolvePageIllustrationSize(PHONE)).toBe(PAGE_ILLUSTRATION_SIZE);
    expect(PAGE_ILLUSTRATION_SIZE).toBe(88);
  });

  it('honours a custom size on a regular phone', () => {
    expect(resolvePageIllustrationSize(PHONE, 96)).toBe(96);
    expect(resolvePageIllustrationSize(PHONE, 168)).toBe(168);
  });

  it.each([
    ['narrow width (iPhone mini class)', { ...PHONE, width: 359 }],
    ['short height (iPhone SE class)', { width: 375, height: 667, fontScale: 1 }],
    ['enlarged text', { ...PHONE, fontScale: 1.3 }],
  ])('goes compact on %s', (_label, window) => {
    expect(resolvePageIllustrationSize(window)).toBe(PAGE_ILLUSTRATION_COMPACT_SIZE);
    expect(PAGE_ILLUSTRATION_COMPACT_SIZE).toBe(72);
  });

  it('scales a custom size by the compact ratio', () => {
    const se = { width: 375, height: 667, fontScale: 1 };
    expect(resolvePageIllustrationSize(se, 96)).toBe(79);
    expect(resolvePageIllustrationSize(se, 168)).toBe(137);
  });

  it('keeps the regular size at the compact thresholds themselves', () => {
    expect(resolvePageIllustrationSize({ width: 360, height: 700, fontScale: 1.2 })).toBe(PAGE_ILLUSTRATION_SIZE);
  });

  it.each([1.6, 2, 3.1])('hides at accessibility text size (fontScale %s)', (fontScale) => {
    expect(resolvePageIllustrationSize({ ...PHONE, fontScale })).toBeNull();
  });

  it('still shows just under the accessibility cut-off, compact', () => {
    expect(resolvePageIllustrationSize({ ...PHONE, fontScale: 1.59 })).toBe(PAGE_ILLUSTRATION_COMPACT_SIZE);
  });

  it('hides in a short window', () => {
    expect(resolvePageIllustrationSize({ width: 393, height: 499, fontScale: 1 })).toBeNull();
    expect(resolvePageIllustrationSize({ width: 393, height: 500, fontScale: 1 })).toBe(PAGE_ILLUSTRATION_COMPACT_SIZE);
  });

  it('hides in landscape, even on a tall tablet window', () => {
    expect(resolvePageIllustrationSize({ width: 852, height: 393, fontScale: 1 })).toBeNull();
    expect(resolvePageIllustrationSize({ width: 1194, height: 834, fontScale: 1 })).toBeNull();
  });

  it.each([0, -10, Number.NaN, Number.POSITIVE_INFINITY])('falls back to the default for an invalid size (%s)', (size) => {
    expect(resolvePageIllustrationSize(PHONE, size)).toBe(PAGE_ILLUSTRATION_SIZE);
  });
});

describe('PAGE_ILLUSTRATION_TITLE_GAP', () => {
  it('is one spacing token, shared by every page', () => {
    expect(Object.values(space)).toContain(PAGE_ILLUSTRATION_TITLE_GAP);
    expect(PAGE_ILLUSTRATION_TITLE_GAP).toBeGreaterThan(0);
  });
});
