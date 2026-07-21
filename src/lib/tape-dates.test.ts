import {
  dueAtForPresetDays,
  isTapeOverdue,
  TAPE_DUE_PRESETS,
} from './tape-dates';

const DAY_MS = 24 * 60 * 60 * 1000;

describe('dueAtForPresetDays', () => {
  it('returns undefined for the no-due-date preset', () => {
    expect(dueAtForPresetDays(null)).toBeUndefined();
  });

  it('returns an ISO datetime exactly N days ahead', () => {
    const now = Date.UTC(2026, 0, 10, 12, 0, 0);
    expect(dueAtForPresetDays(3, now)).toBe(
      new Date(now + 3 * DAY_MS).toISOString(),
    );
    expect(dueAtForPresetDays(7, now)).toBe(
      new Date(now + 7 * DAY_MS).toISOString(),
    );
  });

  it('produces a value CreateTapeRequestInput.dueAt accepts (ISO w/ Z)', () => {
    const iso = dueAtForPresetDays(3);
    expect(iso).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
  });
});

describe('isTapeOverdue', () => {
  const now = Date.UTC(2026, 0, 10, 12, 0, 0);

  it('is false without a due date', () => {
    expect(isTapeOverdue(null, now)).toBe(false);
  });

  it('is false for a future due date', () => {
    expect(isTapeOverdue(new Date(now + DAY_MS).toISOString(), now)).toBe(false);
  });

  it('is true for a past due date', () => {
    expect(isTapeOverdue(new Date(now - DAY_MS).toISOString(), now)).toBe(true);
  });

  it('is false for an unparseable date', () => {
    expect(isTapeOverdue('not-a-date', now)).toBe(false);
  });
});

describe('TAPE_DUE_PRESETS', () => {
  it('offers None / 3 days / 7 days in render order', () => {
    expect(TAPE_DUE_PRESETS.map((p) => p.days)).toEqual([null, 3, 7]);
  });
});
