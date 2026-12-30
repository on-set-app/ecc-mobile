import {
  claimsSheetDrag,
  SHEET_DISMISS_DISTANCE,
  SHEET_DISMISS_VELOCITY,
  SHEET_DRAG_SLOP,
  SHEET_DRAG_ZONE,
  sheetDragDismisses,
  sheetDragOffset,
} from './sheet-drag';

describe('claimsSheetDrag', () => {
  it('takes a vertical pull that starts on the grabber or the bar', () => {
    expect(claimsSheetDrag({ startY: 20, dx: 2, dy: SHEET_DRAG_SLOP + 1 })).toBe(true);
  });

  it('leaves a touch inside the content to the content', () => {
    expect(claimsSheetDrag({ startY: SHEET_DRAG_ZONE + 1, dx: 0, dy: 40 })).toBe(false);
  });

  it('leaves a tap (within the slop) to the button under it', () => {
    expect(claimsSheetDrag({ startY: 20, dx: 0, dy: SHEET_DRAG_SLOP })).toBe(false);
  });

  it('leaves a sideways move alone', () => {
    expect(claimsSheetDrag({ startY: 20, dx: 30, dy: 12 })).toBe(false);
  });

  it('ignores a touch above the sheet', () => {
    expect(claimsSheetDrag({ startY: -4, dx: 0, dy: 30 })).toBe(false);
  });
});

describe('sheetDragOffset', () => {
  it('follows the finger down', () => {
    expect(sheetDragOffset(50)).toBe(50);
  });

  it('barely moves when pulled up', () => {
    expect(sheetDragOffset(-100)).toBeGreaterThan(-20);
    expect(sheetDragOffset(-100)).toBeLessThan(0);
  });
});

describe('sheetDragDismisses', () => {
  it('dismisses past the distance', () => {
    expect(sheetDragDismisses(SHEET_DISMISS_DISTANCE, 0)).toBe(true);
  });

  it('dismisses on a fast flick down', () => {
    expect(sheetDragDismisses(20, SHEET_DISMISS_VELOCITY)).toBe(true);
  });

  it('settles back on a short slow pull', () => {
    expect(sheetDragDismisses(SHEET_DISMISS_DISTANCE - 1, 0.1)).toBe(false);
  });

  it('never dismisses when let go above the rest position', () => {
    expect(sheetDragDismisses(-10, 2)).toBe(false);
  });
});
