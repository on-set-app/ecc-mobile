import {
  FIELD_REVEAL_MARGIN,
  floatingSheetBottomPadding,
  revealScrollOffset,
  SHEET_FLOAT_INSET,
  sheetBottomPadding,
  SHEET_MIN_BOTTOM_GAP,
} from './keyboard-layout';

describe('sheetBottomPadding', () => {
  it('uses the safe-area inset while the keyboard is closed', () => {
    expect(sheetBottomPadding(34, false)).toBe(34);
  });

  it('never drops below the minimum gap on devices without an inset', () => {
    expect(sheetBottomPadding(0, false)).toBe(SHEET_MIN_BOTTOM_GAP);
  });

  it('collapses to the minimum gap while the keyboard is open (no double gap)', () => {
    expect(sheetBottomPadding(34, true)).toBe(SHEET_MIN_BOTTOM_GAP);
  });

  it('honours a custom minimum gap', () => {
    expect(sheetBottomPadding(0, true, 4)).toBe(4);
  });
});

describe('floatingSheetBottomPadding', () => {
  it('pads only the part of the home-indicator inset the float does not already clear', () => {
    expect(floatingSheetBottomPadding(34, false)).toBe(34 - SHEET_FLOAT_INSET);
  });

  it('keeps the minimum gap on devices without an inset', () => {
    expect(floatingSheetBottomPadding(0, false)).toBe(SHEET_MIN_BOTTOM_GAP);
  });

  it('keeps the minimum gap while the sheet floats above the keyboard', () => {
    expect(floatingSheetBottomPadding(34, true)).toBe(SHEET_MIN_BOTTOM_GAP);
  });
});

describe('revealScrollOffset', () => {
  // A form scrolled to the top whose visible area shrank to 400 above the
  // keyboard (or the bar riding on it).
  const base = { scrollY: 0, viewportHeight: 400, margin: FIELD_REVEAL_MARGIN };

  it('leaves a field that is already in view alone', () => {
    expect(revealScrollOffset({ ...base, fieldTop: 100, fieldHeight: 50 })).toBeNull();
  });

  it('lifts a field under the keyboard to sit the margin above it', () => {
    // Bottom 650 → 650 + 24 − 400.
    expect(revealScrollOffset({ ...base, fieldTop: 600, fieldHeight: 50 })).toBe(274);
  });

  it('treats a field inside the margin as hidden', () => {
    // Bottom 390 is in view but closer than 24 to the keyboard.
    expect(revealScrollOffset({ ...base, fieldTop: 340, fieldHeight: 50 })).toBe(14);
  });

  it('brings a field scrolled off the top back down to the margin', () => {
    expect(revealScrollOffset({ ...base, scrollY: 500, fieldTop: 200, fieldHeight: 50 })).toBe(176);
  });

  it('never returns a negative offset', () => {
    expect(revealScrollOffset({ ...base, scrollY: 50, fieldTop: 10, fieldHeight: 50 })).toBe(0);
  });

  it('shows the bottom of a field taller than the viewport, where the caret is', () => {
    expect(revealScrollOffset({ ...base, fieldTop: 100, fieldHeight: 600 })).toBe(324);
  });

  describe('under a clear navigation bar (content inset by 100)', () => {
    // At rest the offset is −100: the content starts below the bar.
    const underBar = { ...base, scrollY: -100, topInset: 100 };

    it('leaves a field below the bar alone', () => {
      expect(revealScrollOffset({ ...underBar, fieldTop: 40, fieldHeight: 50 })).toBeNull();
    });

    it('brings a field hidden under the bar down to the margin below it', () => {
      // Top 200 under a bar ending at 300 (offset 200 + 100) → 200 − 100 − 24.
      expect(revealScrollOffset({ ...underBar, scrollY: 200, fieldTop: 200, fieldHeight: 50 })).toBe(76);
    });

    it('stops at the content top, below the bar', () => {
      expect(revealScrollOffset({ ...underBar, scrollY: 0, fieldTop: 10, fieldHeight: 50 })).toBe(-100);
    });

    it('lifts a field under the keyboard as without the bar', () => {
      expect(revealScrollOffset({ ...underBar, fieldTop: 600, fieldHeight: 50 })).toBe(274);
    });
  });

  it('does nothing before the scroll view is measured or on bad numbers', () => {
    expect(revealScrollOffset({ ...base, viewportHeight: 0, fieldTop: 600, fieldHeight: 50 })).toBeNull();
    expect(revealScrollOffset({ ...base, fieldTop: Number.NaN, fieldHeight: 50 })).toBeNull();
  });
});
