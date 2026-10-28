import {
  calendarDaysAgo,
  dayBucket,
  inboxStamp,
  localDayKey,
  withDaySeparators,
} from './chat-time';

// Local-time constructors so the tests hold in any TZ the runner uses.
const at = (y: number, mo: number, d: number, h = 12, mi = 0) =>
  new Date(y, mo - 1, d, h, mi).toISOString();
const NOW = new Date(2026, 9, 29, 15, 0); // 29 Oct 2026, 15:00 local

describe('localDayKey', () => {
  it('uses the local calendar day', () => {
    expect(localDayKey(at(2026, 10, 29, 23, 50))).toBe('2026-10-29');
    expect(localDayKey(at(2026, 10, 30, 0, 5))).toBe('2026-10-30');
  });

  it('returns an empty key for garbage', () => {
    expect(localDayKey('not a date')).toBe('');
  });
});

describe('calendarDaysAgo / dayBucket', () => {
  it('counts calendar days, not 24h windows', () => {
    expect(calendarDaysAgo(at(2026, 10, 28, 23, 59), NOW)).toBe(1);
    expect(calendarDaysAgo(at(2026, 10, 29, 0, 1), NOW)).toBe(0);
  });

  it('buckets today, yesterday, weekday and date', () => {
    expect(dayBucket(at(2026, 10, 29, 9), 'en', NOW)).toEqual({ kind: 'today' });
    expect(dayBucket(at(2026, 10, 28), 'en', NOW)).toEqual({ kind: 'yesterday' });
    expect(dayBucket(at(2026, 10, 26), 'en', NOW).kind).toBe('weekday');
    expect(dayBucket(at(2026, 10, 1), 'en', NOW).kind).toBe('date');
  });

  it('adds the year only for another year', () => {
    const sameYear = dayBucket(at(2026, 3, 1), 'en', NOW);
    const lastYear = dayBucket(at(2025, 3, 1), 'en', NOW);
    expect(sameYear.kind === 'date' && sameYear.text.includes('2026')).toBe(false);
    expect(lastYear.kind === 'date' && lastYear.text.includes('2025')).toBe(true);
  });

  it('treats a future timestamp (clock skew) as today', () => {
    expect(dayBucket(at(2026, 10, 30), 'en', NOW)).toEqual({ kind: 'today' });
  });
});

describe('inboxStamp', () => {
  it('shows a clock time for today', () => {
    expect(inboxStamp(at(2026, 10, 29, 9, 5), 'en', NOW).kind).toBe('time');
  });

  it('falls through to the day bucket otherwise', () => {
    expect(inboxStamp(at(2026, 10, 28), 'en', NOW)).toEqual({ kind: 'yesterday' });
  });
});

describe('withDaySeparators', () => {
  const msg = (id: string, iso: string) => ({ id, createdAt: iso });

  it('returns nothing for an empty thread', () => {
    expect(withDaySeparators([])).toEqual([]);
  });

  it('puts one separator after the oldest message of each day (newest-first input)', () => {
    const list = [
      msg('m4', at(2026, 10, 29, 10)),
      msg('m3', at(2026, 10, 29, 9)),
      msg('m2', at(2026, 10, 28, 20)),
      msg('m1', at(2026, 10, 28, 8)),
    ];
    const shape = withDaySeparators(list).map((e) =>
      e.type === 'message' ? e.message.id : `|${localDayKey(e.iso)}`,
    );
    expect(shape).toEqual(['m4', 'm3', '|2026-10-29', 'm2', 'm1', '|2026-10-28']);
  });

  it('gives each separator a key unique within the list', () => {
    const list = [msg('b', at(2026, 10, 29)), msg('a', at(2026, 10, 27))];
    const keys = withDaySeparators(list).map((e) => e.key);
    expect(new Set(keys).size).toBe(keys.length);
  });
});
