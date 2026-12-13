import type { ConflictInfo, ConflictItem } from '../shared/dto/availability';
import {
  conflictDisplay,
  conflictSpan,
  hasConflict,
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

  it('reads a null conflict as absent: neither unchecked nor clear', () => {
    // Round 4 set 2: the Calendar is gone, and discover, booking and
    // invitation reads now answer `conflict: null` for every talent. Null is
    // "no check was asked for", so there is nothing to say — not a warning
    // that the schedule could not be checked, and not a tick either.
    expect(toConflictBadge(null)).toEqual({ tone: 'absent' });
    expect(toConflictBadge(undefined)).toEqual({ tone: 'absent' });
  });

  it('reads a status this build does not know as unchecked', () => {
    // Forward compatibility fails safe: an unrecognised state is never a tick.
    const future = { status: 'DEFERRED', items: [] } as unknown as ConflictInfo;
    expect(toConflictBadge(future)).toEqual({ tone: 'unchecked' });
  });

  it('surfaces the first clash and the total for a "+N more" chip', () => {
    const badge = toConflictBadge({
      status: 'CONFLICT',
      items: [booking(), booking({ bookingId: 'b2', projectTitle: 'Series' })],
    });
    expect(badge).toEqual({
      tone: 'clash',
      primary: expect.objectContaining({ projectTitle: 'Ramadan Ad' }),
      count: 2,
      items: [
        expect.objectContaining({ bookingId: 'b1' }),
        expect.objectContaining({ bookingId: 'b2' }),
      ],
    });
  });

  // The Calendar screen is gone (round 4 set 2): a day the talent blocked
  // can no longer be unblocked, so it is not something to warn about.
  it('drops self-blocked days from the clash, its count and its first item', () => {
    const badge = toConflictBadge({
      status: 'CONFLICT',
      items: [blockedDay('2026-09-12'), booking(), blockedDay('2026-09-13')],
    });
    expect(badge).toEqual({
      tone: 'clash',
      primary: expect.objectContaining({ kind: 'BOOKING' }),
      count: 1,
      items: [expect.objectContaining({ kind: 'BOOKING' })],
    });
  });

  it('reads a conflict made only of self-blocked days as clear', () => {
    const onlyBlocked: ConflictInfo = {
      status: 'CONFLICT',
      items: [blockedDay('2026-09-12'), blockedDay('2026-09-13')],
    };
    expect(toConflictBadge(onlyBlocked)).toEqual({ tone: 'clear' });
    expect(hasConflict(onlyBlocked)).toBe(false);
  });

  it('still reads as a clash when the item list arrives empty', () => {
    // Contract says CONFLICT implies at least one item. If that is ever
    // violated the honest render is a warning without a name, not silence.
    expect(toConflictBadge({ status: 'CONFLICT', items: [] })).toEqual({
      tone: 'clash',
      primary: null,
      count: 0,
      items: [],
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

  it('does not gate a warning dialog on an absent result', () => {
    expect(hasConflict(null)).toBe(false);
    expect(hasConflict(undefined)).toBe(false);
  });

  it('does not gate a warning dialog on an unchecked result', () => {
    // UNKNOWN gets its own neutral copy elsewhere; it must not raise the
    // "you're already booked" dialog, which would be a claim we cannot make.
    expect(hasConflict({ status: 'UNKNOWN', items: [] })).toBe(false);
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

// What each surface draws for a result. The components (ConflictChip,
// ConflictNotice, the role's "Your schedule" row) only carry this out.
describe('conflictDisplay', () => {
  const clash: ConflictInfo = { status: 'CONFLICT', items: [booking()] };

  it.each([
    ['null (discover, booking, invitation since the Calendar went)', null],
    ['undefined (a field an endpoint does not send)', undefined],
  ])('draws nothing anywhere for %s', (_name, info) => {
    expect(conflictDisplay(info, { showClear: false })).toBe('nothing');
    // Not even where a clean check would be confirmed.
    expect(conflictDisplay(info, { showClear: true })).toBe('nothing');
  });

  it('still warns for a real clash', () => {
    expect(conflictDisplay(clash, { showClear: false })).toBe('clash');
    expect(conflictDisplay(clash, { showClear: true })).toBe('clash');
  });

  it('keeps UNKNOWN as "could not check"', () => {
    const unknown: ConflictInfo = { status: 'UNKNOWN', items: [] };
    expect(conflictDisplay(unknown, { showClear: false })).toBe('unchecked');
    expect(conflictDisplay(unknown, { showClear: true })).toBe('unchecked');
  });

  it('is silent for NONE unless the surface confirms a clean check', () => {
    // The hub's `{status: 'NONE', items: []}`: no chip, no dialog.
    const none: ConflictInfo = { status: 'NONE', items: [] };
    expect(conflictDisplay(none, { showClear: false })).toBe('nothing');
    expect(conflictDisplay(none, { showClear: true })).toBe('clear');
  });
});
