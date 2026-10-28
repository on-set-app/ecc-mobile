import {
  keyboardOffsetFromWindowTop,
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

describe('keyboardOffsetFromWindowTop', () => {
  it('passes a measured window y through, rounded', () => {
    expect(keyboardOffsetFromWindowTop(119.6)).toBe(120);
  });

  it('clamps missing, negative and non-finite measurements to 0', () => {
    expect(keyboardOffsetFromWindowTop(undefined)).toBe(0);
    expect(keyboardOffsetFromWindowTop(-5)).toBe(0);
    expect(keyboardOffsetFromWindowTop(Number.NaN)).toBe(0);
  });
});
