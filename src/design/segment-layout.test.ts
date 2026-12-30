import { segmentLayout, SegmentWidthModes, systemSegmentFits, usesSystemSegment } from './segment-layout';

// The Segment's own numbers: a 3 pt track padding, 2 pt gaps, 12 pt inset
// (8 when tight) and a 48 pt least option.
const BASE = { padding: 3, gap: 2, inset: 12, tightInset: 8, minOption: 48 };
// A phone's width less the 16 pt gutters on both sides.
const track = (screen: number) => screen - 32;

describe('segmentLayout', () => {
  it('splits the track evenly while every label fits its share', () => {
    // All / Invited / Applied on a 390 pt phone.
    expect(segmentLayout({ ...BASE, trackWidth: track(390), labelWidths: [18, 46, 48] })).toEqual({
      widths: SegmentWidthModes.Equal,
      inset: 12,
    });
  });

  it('sizes the options to their labels when one would be cut at an even share', () => {
    // All / Actor / Model / Commercial on a 320 pt phone: 69 pt shares, and
    // "Commercial" needs 68 + 24.
    expect(segmentLayout({ ...BASE, trackWidth: track(320), labelWidths: [18, 34, 38, 68] })).toEqual({
      widths: SegmentWidthModes.Content,
      inset: 12,
    });
  });

  it('drops to the tight inset when even sizing to the labels would cut one', () => {
    expect(segmentLayout({ ...BASE, trackWidth: track(320), labelWidths: [52, 60, 64, 72] })).toEqual({
      widths: SegmentWidthModes.Content,
      inset: 8,
    });
  });

  it('counts the least option width for a very short label', () => {
    // 225 pt inside: three 20 pt labels take 48 each (not 45) beside 85 for
    // the long one, 229 in all, so the inset tightens.
    const trackWidth = 225 + 3 * 2 + 3 * 2;
    expect(segmentLayout({ ...BASE, trackWidth, labelWidths: [20, 20, 20, 60] })).toEqual({
      widths: SegmentWidthModes.Content,
      inset: 8,
    });
  });

  it('stays even until the track and every label are measured', () => {
    expect(segmentLayout({ ...BASE, trackWidth: 0, labelWidths: [18, 120] }).widths).toBe(SegmentWidthModes.Equal);
    expect(segmentLayout({ ...BASE, trackWidth: 288, labelWidths: [18, 0] }).widths).toBe(SegmentWidthModes.Equal);
    expect(segmentLayout({ ...BASE, trackWidth: 288, labelWidths: [] }).widths).toBe(SegmentWidthModes.Equal);
  });
});

describe('systemSegmentFits', () => {
  it('waits for the track and every label', () => {
    expect(systemSegmentFits(0, [20, 30])).toBeNull();
    expect(systemSegmentFits(358, [20, 0])).toBeNull();
    expect(systemSegmentFits(358, [])).toBeNull();
  });

  it('draws the system control while every label fits an even share', () => {
    // All / Invited / Applied on a 390 pt phone: 118 pt shares.
    expect(systemSegmentFits(track(390), [20, 52, 56])).toBe(true);
  });

  it('falls back when one label would be cut', () => {
    // All / Actor / Model / Commercial on a 320 pt phone: 71 pt shares, and
    // "Commercial" needs 76 + 24.
    expect(systemSegmentFits(track(320), [20, 38, 42, 76])).toBe(false);
  });
});

describe('usesSystemSegment', () => {
  it('is the system control on iOS in English only', () => {
    expect(usesSystemSegment('ios', 'en')).toBe(true);
    expect(usesSystemSegment('ios', 'ar')).toBe(false);
    expect(usesSystemSegment('ios', undefined)).toBe(false);
    expect(usesSystemSegment('android', 'en')).toBe(false);
    expect(usesSystemSegment('web', 'en')).toBe(false);
  });
});
