import {
  buildScheduleIndex,
  dotKinds,
  isBlocked,
  undatedCount,
  type ScheduleSources,
} from './schedule-events';

// =============================================================================
// The calendar's job is to agree with the conflict check. These tests pin the
// two places it could quietly disagree: which bookings count, and what
// happens to a project with no dates.
// =============================================================================

function sources(overrides: Partial<ScheduleSources> = {}): ScheduleSources {
  return {
    bookings: [],
    applications: [],
    savedRoles: [],
    blockedDays: [],
    ...overrides,
  };
}

function booking(status: string, start: string | null, end: string | null) {
  return {
    id: `b-${status}-${start}`,
    status,
    role: {
      id: 'r1',
      title: 'Lead',
      projectTitle: 'Ramadan Ad',
      shootStart: start,
      shootEnd: end,
    },
  };
}

function application(status: string, start: string | null) {
  return {
    id: `a-${status}`,
    status,
    role: {
      id: 'r2',
      title: 'Extra',
      projectTitle: 'Cairo Nights',
      shootStart: start,
      shootEnd: null,
    },
  };
}

describe('buildScheduleIndex — bookings', () => {
  it('plots an accepted booking on every day of its window', () => {
    const index = buildScheduleIndex(
      sources({
        bookings: [booking('ACCEPTED', '2026-09-12T09:00:00Z', '2026-09-14T18:00:00Z')],
      }),
    );
    expect([...index.keys()].sort()).toEqual([
      '2026-09-12',
      '2026-09-13',
      '2026-09-14',
    ]);
  });

  it('treats a missing end as a one-day shoot, not as no shoot', () => {
    // The same reading the server takes. Dropping it would leave a real
    // single-day commitment invisible on the calendar that is supposed to
    // stop you double-booking it.
    const index = buildScheduleIndex(
      sources({ bookings: [booking('ACCEPTED', '2026-09-12T09:00:00Z', null)] }),
    );
    expect([...index.keys()]).toEqual(['2026-09-12']);
  });

  it('ignores an ISSUED offer — an offer is not a commitment', () => {
    // The server's conflict check ignores it too. A dot here would mark a
    // day nothing would ever warn about.
    const index = buildScheduleIndex(
      sources({ bookings: [booking('ISSUED', '2026-09-12T09:00:00Z', null)] }),
    );
    expect(index.size).toBe(0);
  });

  it('ignores declined and cancelled bookings', () => {
    const index = buildScheduleIndex(
      sources({
        bookings: [
          booking('DECLINED', '2026-09-12T09:00:00Z', null),
          booking('CANCELLED', '2026-09-13T09:00:00Z', null),
        ],
      }),
    );
    expect(index.size).toBe(0);
  });

  it('resolves the day in platform time', () => {
    // 22:00 UTC on the 12th is the 13th in Cairo.
    const index = buildScheduleIndex(
      sources({ bookings: [booking('ACCEPTED', '2026-09-12T22:00:00Z', null)] }),
    );
    expect([...index.keys()]).toEqual(['2026-09-13']);
  });

  it('plots nothing for a booking whose project has no dates', () => {
    const index = buildScheduleIndex(
      sources({ bookings: [booking('ACCEPTED', null, null)] }),
    );
    expect(index.size).toBe(0);
  });
});

describe('buildScheduleIndex — DAYS shoots', () => {
  function daysRole(days: string[]) {
    return {
      id: 'r3',
      title: 'Lead',
      projectTitle: 'Split Shoot',
      shootStart: `${days[0]}T00:00:00.000Z`,
      shootEnd: `${days[days.length - 1]}T00:00:00.000Z`,
      shootMode: 'DAYS' as const,
      shootDays: days,
    };
  }

  it('plots a DAYS booking only on its listed days, not the gaps between', () => {
    const index = buildScheduleIndex(
      sources({
        bookings: [
          { id: 'b-days', status: 'ACCEPTED', role: daysRole(['2026-11-12', '2026-11-15', '2026-11-20']) },
        ],
      }),
    );
    expect([...index.keys()].sort()).toEqual(['2026-11-12', '2026-11-15', '2026-11-20']);
  });

  it('plots a DAYS application only on its listed days', () => {
    const index = buildScheduleIndex(
      sources({
        applications: [
          { id: 'a-days', status: 'SUBMITTED', role: daysRole(['2026-11-03', '2026-11-01']) },
        ],
      }),
    );
    expect([...index.keys()].sort()).toEqual(['2026-11-01', '2026-11-03']);
  });

  it('falls back to the range when a DAYS row has an empty list', () => {
    const role = { ...daysRole(['2026-11-12', '2026-11-13']), shootDays: [] };
    const index = buildScheduleIndex(
      sources({ bookings: [{ id: 'b-empty', status: 'ACCEPTED', role }] }),
    );
    expect([...index.keys()].sort()).toEqual(['2026-11-12', '2026-11-13']);
  });

  it('keeps reading a RANGE role as every day of its window', () => {
    const role = {
      ...daysRole(['2026-11-12', '2026-11-14']),
      shootMode: 'RANGE' as const,
      shootDays: [],
    };
    const index = buildScheduleIndex(
      sources({ bookings: [{ id: 'b-range', status: 'ACCEPTED', role }] }),
    );
    expect(index.size).toBe(3);
  });
});

describe('buildScheduleIndex — applications', () => {
  it('plots applications that are still in play', () => {
    const index = buildScheduleIndex(
      sources({
        applications: [
          application('SUBMITTED', '2026-09-20T09:00:00Z'),
          application('SHORTLISTED', '2026-09-21T09:00:00Z'),
        ],
      }),
    );
    expect(index.size).toBe(2);
  });

  it('ignores a rejected or withdrawn application — it is not a plan', () => {
    const index = buildScheduleIndex(
      sources({
        applications: [
          application('REJECTED', '2026-09-20T09:00:00Z'),
          application('WITHDRAWN', '2026-09-21T09:00:00Z'),
        ],
      }),
    );
    expect(index.size).toBe(0);
  });

  it('ignores a BOOKED application — its booking already carries the day', () => {
    // Counting both would draw two dots for one job.
    const index = buildScheduleIndex(
      sources({ applications: [application('BOOKED', '2026-09-20T09:00:00Z')] }),
    );
    expect(index.size).toBe(0);
  });
});

describe('buildScheduleIndex — deadlines and blocked days', () => {
  it('plots a saved call on the day it closes', () => {
    const index = buildScheduleIndex(
      sources({
        savedRoles: [
          {
            id: 'r9',
            title: 'Voice',
            project: { title: 'Doc', applyDeadline: '2026-09-18T20:00:00Z' },
          },
        ],
      }),
    );
    expect(index.get('2026-09-18')?.[0].kind).toBe('deadline');
  });

  it('skips a saved call with no deadline', () => {
    const index = buildScheduleIndex(
      sources({
        savedRoles: [
          { id: 'r9', title: 'Voice', project: { title: 'Doc', applyDeadline: null } },
        ],
      }),
    );
    expect(index.size).toBe(0);
  });

  it('plots blocked days as-is — they are already days, not instants', () => {
    const index = buildScheduleIndex(
      sources({ blockedDays: ['2026-09-12', '2026-09-13'] }),
    );
    expect(isBlocked(index, '2026-09-12')).toBe(true);
    expect(isBlocked(index, '2026-09-14')).toBe(false);
  });

  it('keeps a blocked day and a shoot on the same day side by side', () => {
    const index = buildScheduleIndex(
      sources({
        bookings: [booking('ACCEPTED', '2026-09-12T09:00:00Z', null)],
        blockedDays: ['2026-09-12'],
      }),
    );
    expect(index.get('2026-09-12')).toHaveLength(2);
  });
});

describe('dotKinds', () => {
  it('returns each kind once, in commitment-first order', () => {
    const index = buildScheduleIndex(
      sources({
        bookings: [booking('ACCEPTED', '2026-09-12T09:00:00Z', null)],
        applications: [application('SUBMITTED', '2026-09-12T09:00:00Z')],
        blockedDays: ['2026-09-12'],
      }),
    );
    expect(dotKinds(index.get('2026-09-12'))).toEqual([
      'shoot',
      'application',
      'blocked',
    ]);
  });

  it('is empty for a day with nothing on it', () => {
    expect(dotKinds(undefined)).toEqual([]);
    expect(dotKinds([])).toEqual([]);
  });
});

describe('undatedCount', () => {
  it('counts what could not be plotted, so the screen can say so', () => {
    // A calendar that silently omits four undated applications looks like a
    // calendar with nothing on it.
    expect(
      undatedCount(
        sources({
          bookings: [booking('ACCEPTED', null, null)],
          applications: [application('SUBMITTED', null)],
        }),
      ),
    ).toBe(2);
  });

  it('does not count things it would have ignored anyway', () => {
    expect(
      undatedCount(
        sources({
          bookings: [booking('DECLINED', null, null)],
          applications: [application('REJECTED', null)],
        }),
      ),
    ).toBe(0);
  });
});
