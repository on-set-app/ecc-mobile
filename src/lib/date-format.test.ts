import {
  formatDateRange,
  formatDay,
  formatDayYear,
  formatMonthYear,
  formatTime,
  formatWeekdayDay,
  joinList,
} from './date-format';

const NOW = new Date(2026, 10, 9); // 9 Nov 2026
// Removes the bidi isolates (LRI U+2066, FSI U+2068, PDI U+2069).
const strip = (s: string) => s.replace(/[\u2066\u2068\u2069]/g, '').replace(/\u00a0/g, ' ');

describe('date-format', () => {
  test('formatDay writes day and short month', () => {
    expect(formatDay(new Date(2026, 11, 7), 'en')).toBe('7 Dec');
  });

  test('formatWeekdayDay writes weekday, day and short month, Latin digits in Arabic', () => {
    expect(formatWeekdayDay(new Date(2027, 0, 4, 12), 'en')).toBe('Mon 4 Jan');
    expect(formatWeekdayDay(new Date(2027, 0, 4, 12), 'ar')).toBe('الاثنين، 4 يناير');
  });

  test('formatWeekdayDay names the Cairo day, not the device day', () => {
    // 22:30 UTC on Mon 4 Jan is 00:30 on Tue 5 Jan in Cairo (UTC+2).
    expect(formatWeekdayDay('2027-01-04T22:30:00.000Z', 'en')).toBe('Tue 5 Jan');
    expect(formatWeekdayDay('2027-01-04T22:30:00.000Z', 'ar')).toBe('الثلاثاء، 5 يناير');
    expect(formatWeekdayDay('2027-01-04T21:30:00.000Z', 'en')).toBe('Mon 4 Jan');
  });

  test('formatDayYear adds the year only outside the current year', () => {
    expect(formatDayYear(new Date(2026, 11, 7), 'en', NOW)).toBe('7 Dec');
    expect(formatDayYear(new Date(2027, 0, 20), 'en', NOW)).toBe('20 Jan 2027');
  });

  test('a range inside one month shares the month', () => {
    expect(strip(formatDateRange(new Date(2026, 11, 7), new Date(2026, 11, 15), 'en', NOW))).toBe('7–15 Dec');
  });

  test('a range across months in this year uses a spaced dash', () => {
    expect(strip(formatDateRange(new Date(2026, 10, 16), new Date(2026, 11, 2), 'en', NOW))).toBe('16 Nov – 2 Dec');
  });

  test('a range across years names both years', () => {
    expect(strip(formatDateRange(new Date(2026, 11, 16), new Date(2027, 0, 20), 'en', NOW))).toBe(
      '16 Dec 2026 – 20 Jan 2027',
    );
  });

  test('a one-day range is one date; a missing end is the start', () => {
    expect(strip(formatDateRange(new Date(2026, 11, 7), new Date(2026, 11, 7), 'en', NOW))).toBe('7 Dec');
    expect(strip(formatDateRange(new Date(2026, 11, 7), null, 'en', NOW))).toBe('7 Dec');
  });

  test('ranges are isolated so they keep their order inside Arabic text', () => {
    const r = formatDateRange(new Date(2026, 11, 7), new Date(2026, 11, 15), 'ar', NOW);
    expect(r.startsWith('\u2068')).toBe(true);
    expect(r.endsWith('\u2069')).toBe(true);
    // The day pair is LTR-isolated so it never flips to "15–7"; Western
    // digits in Arabic (intl-locale policy).
    expect(r).toContain('\u20667–15\u2069');
  });

  test('times are 12-hour in both languages', () => {
    const t = new Date(2026, 10, 9, 15, 36);
    expect(formatTime(t, 'en').toLowerCase()).toMatch(/^3:36\s?pm$/);
    expect(formatTime(t, 'ar')).toMatch(/3:36/);
  });

  test('joinList uses the Arabic comma in Arabic', () => {
    expect(joinList(['a', 'b'], 'en')).toBe('a, b');
    expect(joinList(['أ', 'ب'], 'ar')).toBe('أ، ب');
  });
});

describe('date-format wrapping', () => {
  test('a date in a range never breaks across lines; only the dash may', () => {
    for (const lang of ['en', 'ar'] as const) {
      const cross = formatDateRange(new Date(2026, 11, 24), new Date(2027, 0, 28), lang, NOW);
      expect(cross.split(' ')).toHaveLength(3); // "<side> – <side>"
      const month = formatDateRange(new Date(2026, 11, 7), new Date(2026, 11, 15), lang, NOW);
      expect(month).not.toContain(' ');
    }
  });
});

describe('date-format bidi', () => {
  test('each end of a cross-year range is isolated so Arabic never scrambles it', () => {
    const r = formatDateRange(new Date(2026, 11, 16), new Date(2027, 0, 20), 'ar', new Date(2026, 10, 9));
    // outer isolate + one isolate per side
    expect(r.split('\u2068').length - 1).toBe(3);
    expect(r).toMatch(/\u2069 – \u2068/);
  });
});

describe('formatMonthYear', () => {
  test('writes the short month and year', () => {
    expect(strip(formatMonthYear('2026-11-01T00:00:00.000Z', 'en'))).toBe('Nov 2026');
  });

  test('keeps Latin digits in Arabic', () => {
    expect(strip(formatMonthYear('2026-11-01T00:00:00.000Z', 'ar'))).toBe('نوفمبر 2026');
  });

  test('reads a first-of-month value in UTC, so it never slips to the month before', () => {
    expect(strip(formatMonthYear('2026-01-01T00:00:00.000Z', 'en'))).toBe('Jan 2026');
  });

  test('never wraps between month and year', () => {
    expect(formatMonthYear('2026-11-01T00:00:00.000Z', 'en')).not.toContain(' ');
  });
});
