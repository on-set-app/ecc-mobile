import {
  FRESHNESS_UNKNOWN_AGE_MONTHS,
  freshnessState,
  oldestTypedSlotAgeMonths,
  photoAgeMonths,
  triageBucket,
  type FreshnessMediaLike,
} from './freshness';

// Fixed "now" so month math is deterministic: August 2026 (UTC).
const NOW = new Date('2026-08-15T12:00:00Z');

describe('photoAgeMonths', () => {
  test('counts whole UTC calendar months from capturedAt', () => {
    expect(photoAgeMonths('2026-02-01T00:00:00Z', '2026-08-01T00:00:00Z', NOW)).toBe(6);
    expect(photoAgeMonths('2025-08-01T00:00:00Z', '2026-08-01T00:00:00Z', NOW)).toBe(12);
    expect(photoAgeMonths('2026-08-01T00:00:00Z', '2026-08-01T00:00:00Z', NOW)).toBe(0);
  });

  test('is day-aware — a month does not tick until the day-of-month is reached', () => {
    // Feb 28 → Aug 15: the 28th hasn't come round in August yet, so 5.
    expect(photoAgeMonths('2026-02-28T23:59:59Z', '2026-08-01T00:00:00Z', NOW)).toBe(5);
    // Jul 31 → Aug 15: not even one full month.
    expect(photoAgeMonths('2026-07-31T00:00:00Z', '2026-08-01T00:00:00Z', NOW)).toBe(0);
    // Same day-of-month → the month counts.
    expect(photoAgeMonths('2026-02-15T00:00:00Z', '2026-08-01T00:00:00Z', NOW)).toBe(6);
  });

  test('mid-month createdAt fallback is not over-aged (the Dec-31 case)', () => {
    // The bug: 2025-12-31 read as 12 months old on 2026-12-01 (really 11m 1d),
    // jumping to state 3 / triage "now" a whole month early.
    const dec1 = new Date('2026-12-01T00:00:00Z');
    expect(photoAgeMonths(null, '2025-12-31T18:00:00Z', dec1)).toBe(11);
    expect(photoAgeMonths(null, '2025-12-31T18:00:00Z', new Date('2026-12-31T00:00:00Z'))).toBe(12);
  });

  test('exact threshold boundaries land on the day, not the month', () => {
    // 6-month badge boundary.
    expect(photoAgeMonths(null, '2026-02-16T00:00:00Z', NOW)).toBe(5);
    expect(photoAgeMonths(null, '2026-02-15T00:00:00Z', NOW)).toBe(6);
    // 9-month "soon" boundary.
    expect(photoAgeMonths(null, '2025-11-16T00:00:00Z', NOW)).toBe(8);
    expect(photoAgeMonths(null, '2025-11-15T00:00:00Z', NOW)).toBe(9);
    // 12-month "now" boundary.
    expect(photoAgeMonths(null, '2025-08-16T00:00:00Z', NOW)).toBe(11);
    expect(photoAgeMonths(null, '2025-08-15T00:00:00Z', NOW)).toBe(12);
  });

  test('first-of-month capturedAt behaves exactly like a pure calendar delta', () => {
    // capturedAt is stored as the first of the month — day-awareness must
    // never change these (day 1 <= any "now" day-of-month).
    for (const [captured, expected] of [
      ['2026-08-01T00:00:00Z', 0],
      ['2026-07-01T00:00:00Z', 1],
      ['2026-02-01T00:00:00Z', 6],
      ['2025-11-01T00:00:00Z', 9],
      ['2025-08-01T00:00:00Z', 12],
    ] as const) {
      expect(photoAgeMonths(captured, '2026-08-01T00:00:00Z', NOW)).toBe(expected);
    }
    // …including when "now" itself is the first of the month.
    const firstOfMonth = new Date('2026-08-01T00:00:00Z');
    expect(photoAgeMonths('2026-02-01T00:00:00Z', '2026-08-01T00:00:00Z', firstOfMonth)).toBe(6);
  });

  test('falls back to createdAt when capturedAt is null', () => {
    expect(photoAgeMonths(null, '2026-01-10T09:30:00Z', NOW)).toBe(7);
  });

  test('malformed capturedAt falls back to createdAt instead of reading fresh', () => {
    expect(photoAgeMonths('not-a-date', '2025-02-01T00:00:00Z', NOW)).toBe(18);
    expect(photoAgeMonths('', '2026-02-01T00:00:00Z', NOW)).toBe(6);
  });

  test('two unparseable dates read as stale, never as fresh', () => {
    const age = photoAgeMonths('not-a-date', 'also-garbage', NOW);
    expect(age).toBe(FRESHNESS_UNKNOWN_AGE_MONTHS);
    expect(freshnessState(age)).toBe(3);
    expect(triageBucket(age)).toBe('now');
  });

  test('prefers capturedAt over createdAt when both present', () => {
    expect(photoAgeMonths('2025-08-01T00:00:00Z', '2026-08-01T00:00:00Z', NOW)).toBe(12);
  });

  test('future dates clamp to 0', () => {
    expect(photoAgeMonths('2026-09-01T00:00:00Z', '2026-08-01T00:00:00Z', NOW)).toBe(0);
    expect(photoAgeMonths(null, '2027-01-01T00:00:00Z', NOW)).toBe(0);
  });

  test('crosses year boundaries correctly', () => {
    expect(photoAgeMonths('2024-11-01T00:00:00Z', '2026-08-01T00:00:00Z', NOW)).toBe(21);
  });
});

describe('freshnessState', () => {
  test('null (no typed-slot photos) reads as state 0', () => {
    expect(freshnessState(null)).toBe(0);
  });

  test.each([
    [0, 0],
    [5, 0],
    [6, 1], // exact lower boundary of the 6–9 band
    [8, 1],
    [9, 2], // exact lower boundary of the 9–12 band
    [11, 2],
    [12, 3], // exact ≥12 boundary
    [24, 3],
  ] as const)('%i months → state %i', (months, state) => {
    expect(freshnessState(months)).toBe(state);
  });
});

describe('triageBucket', () => {
  test.each([
    [0, 'ok'],
    [8, 'ok'],
    [9, 'soon'], // exact boundary
    [11, 'soon'],
    [12, 'now'], // exact boundary
    [30, 'now'],
  ] as const)('%i months → %s', (months, bucket) => {
    expect(triageBucket(months)).toBe(bucket);
  });
});

describe('oldestTypedSlotAgeMonths', () => {
  const item = (
    kind: string,
    shotType: string | null,
    capturedAt: string | null,
    createdAt = '2026-08-01T00:00:00Z',
  ): FreshnessMediaLike => ({ kind, shotType, capturedAt, createdAt });

  test('null when no typed-slot IMAGE exists', () => {
    expect(oldestTypedSlotAgeMonths([], NOW)).toBeNull();
    expect(
      oldestTypedSlotAgeMonths(
        [
          item('IMAGE', 'OTHER', '2025-01-01T00:00:00Z'),
          item('IMAGE', null, '2025-01-01T00:00:00Z'),
          item('VIDEO', null, null, '2025-01-01T00:00:00Z'),
        ],
        NOW,
      ),
    ).toBeNull();
  });

  test('returns the OLDEST filled slot age across slots', () => {
    expect(
      oldestTypedSlotAgeMonths(
        [
          item('IMAGE', 'HEADSHOT', '2026-06-01T00:00:00Z'), // 2mo
          item('IMAGE', 'FULL_BODY', '2025-05-01T00:00:00Z'), // 15mo — oldest
          item('IMAGE', 'DIGITALS', '2026-01-01T00:00:00Z'), // 7mo
        ],
        NOW,
      ),
    ).toBe(15);
  });

  test('typed-slot photo with null capturedAt falls back to createdAt', () => {
    expect(
      oldestTypedSlotAgeMonths([item('IMAGE', 'PROFILE', null, '2026-03-01T00:00:00Z')], NOW),
    ).toBe(5);
  });

  test('a slot photo with unparseable dates surfaces as stale, not as fresh', () => {
    expect(
      oldestTypedSlotAgeMonths([item('IMAGE', 'HEADSHOT', 'garbage', 'garbage')], NOW),
    ).toBe(FRESHNESS_UNKNOWN_AGE_MONTHS);
  });

  test('ignores videos even if they somehow carry a slot shotType', () => {
    expect(
      oldestTypedSlotAgeMonths([item('VIDEO', 'HEADSHOT', '2020-01-01T00:00:00Z')], NOW),
    ).toBeNull();
  });
});
