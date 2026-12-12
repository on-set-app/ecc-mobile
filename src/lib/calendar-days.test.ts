import {
  addDays,
  daysBetween,
  expandRange,
  formatCalendarDay,
  formatDayRange,
  isCalendarDay,
  toCalendarDay,
} from './calendar-days';

// =============================================================================
// The properties worth pinning are the ones a calendar gets wrong quietly:
// the boundaries (month, year, leap day), the timezone (a day must never
// become an instant), and the caps the API enforces.
// =============================================================================

describe('toCalendarDay', () => {
  it('resolves an instant in platform time, not UTC', () => {
    // 22:00 UTC on the 12th is 01:00 on the 13th in Cairo (+03). Resolving
    // in UTC would put this shoot on the wrong date on the user's screen.
    expect(toCalendarDay(new Date('2026-09-12T22:00:00Z'))).toBe('2026-09-13');
  });

  it('does not roll a morning instant backwards', () => {
    expect(toCalendarDay(new Date('2026-09-12T06:00:00Z'))).toBe('2026-09-12');
  });

  it('zero-pads, so string comparison stays chronological', () => {
    expect(toCalendarDay(new Date('2026-01-05T09:00:00Z'))).toBe('2026-01-05');
  });
});

describe('addDays', () => {
  it('crosses a month boundary', () => {
    expect(addDays('2026-09-30', 1)).toBe('2026-10-01');
  });

  it('crosses a year boundary', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
  });

  it('crosses a leap day', () => {
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
    expect(addDays('2026-02-28', 1)).toBe('2026-03-01');
  });

  it('goes backwards', () => {
    expect(addDays('2026-01-01', -1)).toBe('2025-12-31');
  });

  it('is unaffected by the device timezone', () => {
    // The arithmetic runs through Date.UTC precisely so this holds; a
    // `new Date('2026-09-12')` implementation would fail west of Greenwich.
    expect(addDays('2026-09-12', 0)).toBe('2026-09-12');
  });
});

describe('daysBetween', () => {
  it('counts whole days forwards and backwards', () => {
    expect(daysBetween('2026-09-12', '2026-09-14')).toBe(2);
    expect(daysBetween('2026-09-14', '2026-09-12')).toBe(-2);
  });

  it('survives a DST-style offset change unscathed', () => {
    // Egypt observes DST; a naive (t2 - t1) / 86400000 on local midnights
    // would return 30.958… across the shift and floor to 30.
    expect(daysBetween('2026-04-01', '2026-05-01')).toBe(30);
  });
});

describe('expandRange', () => {
  it('is inclusive on both ends', () => {
    expect(expandRange('2026-09-12', '2026-09-14')).toEqual([
      '2026-09-12',
      '2026-09-13',
      '2026-09-14',
    ]);
  });

  it('returns the single day when both ends match', () => {
    expect(expandRange('2026-09-12', '2026-09-12')).toEqual(['2026-09-12']);
  });

  it('returns nothing for an inverted range instead of throwing', () => {
    // Dragging a selection backwards is a normal gesture, not an error.
    expect(expandRange('2026-09-14', '2026-09-12')).toEqual([]);
  });
});

describe('formatCalendarDay', () => {
  it('renders the day it was given, not the day before', () => {
    // The bug this exists to prevent: toLocaleDateString on a parsed
    // 'YYYY-MM-DD' shifts midnight UTC into local time and shows the 11th.
    expect(formatCalendarDay('2026-09-12', 'en')).toBe('12 Sept');
  });

  it('localizes month names to Arabic but keeps Western digits', () => {
    // One digit policy app-wide (see src/lib/intl-locale.ts): Arabic month
    // names, Latin numerals, so a screen never mixes ١٢ with 12.
    const label = formatCalendarDay('2026-09-12', 'ar');
    expect(label).toContain('سبتمبر');
    expect(label).toContain('12');
    expect(label).not.toContain('١٢');
  });
});

describe('formatDayRange', () => {
  it('drops the repeated month inside one month', () => {
    expect(formatDayRange('2026-09-12', '2026-09-14', 'en')).toBe('12–14 Sept');
  });

  it('keeps both months when the range crosses one', () => {
    expect(formatDayRange('2026-09-29', '2026-10-02', 'en')).toBe(
      '29 Sept–2 Oct',
    );
  });

  it('collapses a single day to one date', () => {
    expect(formatDayRange('2026-09-12', '2026-09-12', 'en')).toBe('12 Sept');
  });
});

describe('isCalendarDay', () => {
  it('accepts a real day', () => {
    expect(isCalendarDay('2026-09-12')).toBe(true);
  });

  it('rejects a date that does not exist', () => {
    // JS would roll this into 3 March rather than complain.
    expect(isCalendarDay('2026-02-31')).toBe(false);
    expect(isCalendarDay('2026-13-01')).toBe(false);
  });

  it('rejects an instant', () => {
    expect(isCalendarDay('2026-09-12T00:00:00.000Z')).toBe(false);
  });
});
