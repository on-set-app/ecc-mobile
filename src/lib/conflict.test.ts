import type { ConflictInfo, ConflictItem } from '../shared/dto/availability';
import {
  conflictDays,
  conflictSpan,
  hasConflict,
  isSelfBlocked,
  shouldShowScheduleCheck,
  toConflictBadge,
} from './conflict';

// =============================================================================
// One property matters more than everything else here: an unchecked result
// must never read as a clear one. Every other test in this file exists to
// stop a future refactor collapsing the third state.
// =============================================================================

function booking(overrides: Partial<ConflictItem> = {}): ConflictItem {
  return {
    kind: 'BOOKING',
    bookingId: 'b1',
    projectId: 'p1',
    projectTitle: 'Ramadan Ad',
    start: '2026-09-12',
    end: '2026-09-14',
    ...overrides,
  };
}

function blockedDay(day: string): ConflictItem {
  return {
    kind: 'BLOCKED_DAY',
    bookingId: null,
    projectId: null,
    projectTitle: null,
    start: day,
    end: day,
  };
}

describe('toConflictBadge', () => {
  it('reads NONE as clear', () => {
    expect(toConflictBadge({ status: 'NONE', items: [] })).toEqual({
      tone: 'clear',
    });
  });

  it('reads UNKNOWN as unchecked, NOT as clear', () => {
    // The whole reason this module exists. UNKNOWN means the project has no
    // shoot dates, so the check could not run — and most projects published
    // before Phase 8 have none. A tick here is the failure that costs a
    // talent a double-booked day.
    expect(toConflictBadge({ status: 'UNKNOWN', items: [] })).toEqual({
      tone: 'unchecked',
    });
  });

  it('reads a null conflict as unchecked, not clear', () => {
    // Absent is not the same as fine. Null means the server could not check.
    expect(toConflictBadge(null)).toEqual({ tone: 'unchecked' });
    expect(toConflictBadge(undefined)).toEqual({ tone: 'unchecked' });
  });

  it('reads a status this build does not know as unchecked', () => {
    // Forward compatibility fails safe: an unrecognised state is never a tick.
    const future = { status: 'DEFERRED', items: [] } as unknown as ConflictInfo;
    expect(toConflictBadge(future)).toEqual({ tone: 'unchecked' });
  });

  it('surfaces the first clash and the total for a "+N more" chip', () => {
    const badge = toConflictBadge({
      status: 'CONFLICT',
      items: [booking(), blockedDay('2026-09-13')],
    });
    expect(badge).toEqual({
      tone: 'clash',
      primary: expect.objectContaining({ projectTitle: 'Ramadan Ad' }),
      count: 2,
    });
  });

  it('still reads as a clash when the item list arrives empty', () => {
    // Contract says CONFLICT implies at least one item. If that is ever
    // violated the honest render is a warning without a name, not silence.
    expect(toConflictBadge({ status: 'CONFLICT', items: [] })).toEqual({
      tone: 'clash',
      primary: null,
      count: 0,
    });
  });
});

describe('hasConflict', () => {
  it('is true only for a checked, real clash', () => {
    expect(hasConflict({ status: 'CONFLICT', items: [booking()] })).toBe(true);
    expect(hasConflict({ status: 'NONE', items: [] })).toBe(false);
    expect(hasConflict({ status: 'UNKNOWN', items: [] })).toBe(false);
    expect(hasConflict(null)).toBe(false);
  });

  it('does not gate a warning dialog on an unchecked result', () => {
    // UNKNOWN gets its own neutral copy elsewhere; it must not raise the
    // "you're already booked" dialog, which would be a claim we cannot make.
    expect(hasConflict({ status: 'UNKNOWN', items: [] })).toBe(false);
  });
});

describe('isSelfBlocked', () => {
  it('separates a day the talent blocked from a commitment to a producer', () => {
    // "You marked yourself unavailable" is undoable; "you're booked" is not.
    expect(isSelfBlocked(blockedDay('2026-09-13'))).toBe(true);
    expect(isSelfBlocked(booking())).toBe(false);
  });
});

describe('conflictSpan', () => {
  it('flags a one-day clash so copy can drop the range', () => {
    expect(conflictSpan(blockedDay('2026-09-13'))).toEqual({
      start: '2026-09-13',
      end: '2026-09-13',
      single: true,
    });
  });

  it('returns the days untouched, never re-derived', () => {
    // Passing these through a timezone-applying formatter renders a shoot on
    // the 12th as the 11th for any device west of Cairo.
    expect(conflictSpan(booking())).toEqual({
      start: '2026-09-12',
      end: '2026-09-14',
      single: false,
    });
  });
});

describe('shouldShowScheduleCheck', () => {
  // Q2.3 (P-07, P-33, T-22): the check is only meaningful for a talent
  // deciding whether to accept a pending offer. Everywhere else `conflict`
  // is null by contract, not by failure, so showing the "unchecked" notice
  // there falsely reads as "this project has no shoot dates".
  it('shows for a talent looking at an ISSUED offer', () => {
    expect(shouldShowScheduleCheck('ISSUED', 'TALENT')).toBe(true);
  });

  it('hides once the talent has accepted, declined, or the booking ended', () => {
    expect(shouldShowScheduleCheck('ACCEPTED', 'TALENT')).toBe(false);
    expect(shouldShowScheduleCheck('DECLINED', 'TALENT')).toBe(false);
    expect(shouldShowScheduleCheck('CANCELLED', 'TALENT')).toBe(false);
    expect(shouldShowScheduleCheck('COMPLETED', 'TALENT')).toBe(false);
  });

  it('hides for a producer at every status — the server never computes it for them', () => {
    expect(shouldShowScheduleCheck('ISSUED', 'PRODUCER')).toBe(false);
    expect(shouldShowScheduleCheck('ACCEPTED', 'PRODUCER')).toBe(false);
    expect(shouldShowScheduleCheck('COMPLETED', 'PRODUCER')).toBe(false);
  });

  it('hides for an admin viewer', () => {
    expect(shouldShowScheduleCheck('ISSUED', 'ADMIN')).toBe(false);
  });
});

describe('conflictDays', () => {
  it('expands every clash to its days, deduplicated and ascending', () => {
    expect(
      conflictDays({
        status: 'CONFLICT',
        items: [booking(), blockedDay('2026-09-13'), blockedDay('2026-09-16')],
      }),
    ).toEqual(['2026-09-12', '2026-09-13', '2026-09-14', '2026-09-16']);
  });

  it('is empty when nothing was found or nothing was checked', () => {
    expect(conflictDays({ status: 'NONE', items: [] })).toEqual([]);
    expect(conflictDays({ status: 'UNKNOWN', items: [] })).toEqual([]);
    expect(conflictDays(null)).toEqual([]);
  });

  it('yields nothing rather than looping on a malformed window', () => {
    expect(
      conflictDays({
        status: 'CONFLICT',
        items: [booking({ start: '2026-09-14', end: '2026-09-12' })],
      }),
    ).toEqual([]);
  });
});
