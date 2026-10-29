import { formatShootWindow, shootDayRuns, shootWindowDays } from './shoot-window';

const NOW = new Date(Date.UTC(2026, 9, 29));

describe('formatShootWindow — RANGE', () => {
  it('returns null when no dates are set', () => {
    expect(
      formatShootWindow({ shootMode: 'RANGE', shootStart: null, shootEnd: null }, 'en'),
    ).toBeNull();
  });

  it('formats a range in the current year without the year by default', () => {
    expect(
      formatShootWindow(
        { shootStart: '2026-11-12T00:00:00.000Z', shootEnd: '2026-11-20T00:00:00.000Z' },
        'en',
        { now: NOW },
      ),
    ).toBe('12 Nov → 20 Nov');
  });

  it('prints the year when asked to', () => {
    expect(
      formatShootWindow(
        { shootStart: '2026-11-12T00:00:00.000Z', shootEnd: '2026-11-20T00:00:00.000Z' },
        'en',
        { now: NOW, year: 'always', separator: '→' },
      ),
    ).toBe('12 Nov 2026 → 20 Nov 2026');
  });

  it('prints the year automatically when the range leaves this year', () => {
    expect(
      formatShootWindow(
        { shootStart: '2026-12-28T00:00:00.000Z', shootEnd: '2027-01-03T00:00:00.000Z' },
        'en',
        { now: NOW },
      ),
    ).toBe('28 Dec 2026 → 3 Jan 2027');
  });

  it('keeps the arrow on open-ended ranges', () => {
    expect(
      formatShootWindow({ shootStart: '2026-11-12T00:00:00.000Z', shootEnd: null }, 'en', {
        now: NOW,
      }),
    ).toBe('12 Nov →');
    expect(
      formatShootWindow({ shootStart: null, shootEnd: '2026-11-12T00:00:00.000Z' }, 'en', {
        now: NOW,
      }),
    ).toBe('→ 12 Nov');
  });

  it('collapses a one-day range to a single date', () => {
    expect(
      formatShootWindow(
        { shootStart: '2026-11-12T00:00:00.000Z', shootEnd: '2026-11-12T00:00:00.000Z' },
        'en',
        { now: NOW },
      ),
    ).toBe('12 Nov');
  });
});

describe('formatShootWindow — DAYS', () => {
  const base = {
    shootMode: 'DAYS' as const,
    shootStart: '2026-11-12T00:00:00.000Z',
    shootEnd: '2026-11-20T00:00:00.000Z',
  };

  it('lists a short set of days, month written once', () => {
    expect(
      formatShootWindow({ ...base, shootDays: ['2026-11-20', '2026-11-12', '2026-11-15'] }, 'en', {
        now: NOW,
      }),
    ).toBe('12, 15, 20 Nov');
  });

  it('groups days by month', () => {
    expect(
      formatShootWindow({ ...base, shootDays: ['2026-10-30', '2026-11-02', '2026-11-05'] }, 'en', {
        now: NOW,
      }),
    ).toBe('30 Oct, 2, 5 Nov');
  });

  it('collapses a long list to a count and the span', () => {
    expect(
      formatShootWindow(
        {
          ...base,
          shootDays: ['2026-11-12', '2026-11-14', '2026-11-16', '2026-11-18', '2026-11-20'],
        },
        'en',
        { now: NOW, daysCount: (n) => `${n} shoot days` },
      ),
    ).toBe('5 shoot days · 12–20 Nov');
  });

  it('spans months in the collapsed form', () => {
    expect(
      formatShootWindow(
        {
          ...base,
          shootDays: ['2026-10-30', '2026-11-01', '2026-11-03'],
        },
        'en',
        { now: NOW, maxListedDays: 2 },
      ),
    ).toBe('3 days · 30 Oct–3 Nov');
  });

  it('formats a single day', () => {
    expect(formatShootWindow({ ...base, shootDays: ['2026-11-12'] }, 'en', { now: NOW })).toBe(
      '12 Nov',
    );
  });

  it('adds the year when the days are not this year', () => {
    expect(
      formatShootWindow({ ...base, shootDays: ['2027-01-04', '2027-01-09'] }, 'en', {
        now: NOW,
      }),
    ).toBe('4, 9 Jan 2027');
  });

  it('falls back to the range when DAYS has no days', () => {
    expect(formatShootWindow({ ...base, shootDays: [] }, 'en', { now: NOW })).toBe(
      '12 Nov → 20 Nov',
    );
  });

  it('uses Western digits and an Arabic comma in Arabic', () => {
    const out = formatShootWindow(
      { ...base, shootDays: ['2026-11-12', '2026-11-15'] },
      'ar',
      { now: NOW },
    );
    expect(out).toMatch(/^12، 15 /);
  });
});

describe('shootWindowDays', () => {
  it('is empty for RANGE', () => {
    expect(
      shootWindowDays({ shootMode: 'RANGE', shootDays: ['2026-11-12'], shootStart: null, shootEnd: null }),
    ).toEqual([]);
  });

  it('sorts, de-duplicates and drops malformed entries', () => {
    expect(
      shootWindowDays({
        shootMode: 'DAYS',
        shootDays: ['2026-11-15', 'nope', '2026-11-12', '2026-11-15'],
        shootStart: null,
        shootEnd: null,
      }),
    ).toEqual(['2026-11-12', '2026-11-15']);
  });
});

describe('shootDayRuns', () => {
  it('groups consecutive days into one run and leaves gaps as separate runs', () => {
    expect(shootDayRuns(['2026-11-12', '2026-11-13', '2026-11-15', '2026-11-20', '2026-11-21'])).toEqual([
      { start: '2026-11-12', end: '2026-11-13' },
      { start: '2026-11-15', end: '2026-11-15' },
      { start: '2026-11-20', end: '2026-11-21' },
    ]);
  });

  it('runs across a month boundary', () => {
    expect(shootDayRuns(['2026-10-31', '2026-11-01'])).toEqual([
      { start: '2026-10-31', end: '2026-11-01' },
    ]);
  });

  it('sorts and de-duplicates its input first', () => {
    expect(shootDayRuns(['2026-11-03', '2026-11-01', '2026-11-03'])).toEqual([
      { start: '2026-11-01', end: '2026-11-01' },
      { start: '2026-11-03', end: '2026-11-03' },
    ]);
  });

  it('is empty for no days', () => {
    expect(shootDayRuns([])).toEqual([]);
  });
});
