import {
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

  test('ignores day-of-month — late-month capture still counts the month diff', () => {
    // Feb 28 → Aug 15 is 6 calendar months even though <6×30 days… wait, it
    // is >180 days; the point is day-of-month never shifts the result.
    expect(photoAgeMonths('2026-02-28T23:59:59Z', '2026-08-01T00:00:00Z', NOW)).toBe(6);
    expect(photoAgeMonths('2026-07-31T00:00:00Z', '2026-08-01T00:00:00Z', NOW)).toBe(1);
  });

  test('falls back to createdAt when capturedAt is null', () => {
    expect(photoAgeMonths(null, '2026-01-10T09:30:00Z', NOW)).toBe(7);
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

  test('ignores videos even if they somehow carry a slot shotType', () => {
    expect(
      oldestTypedSlotAgeMonths([item('VIDEO', 'HEADSHOT', '2020-01-01T00:00:00Z')], NOW),
    ).toBeNull();
  });
});
