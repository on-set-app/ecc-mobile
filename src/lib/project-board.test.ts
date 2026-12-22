import type { BookingView } from '../shared/dto/booking';

import {
  applicationView,
  BOARD_HINT_KEYS,
  BOARD_SEGMENTS,
  BOARD_SWIPE,
  boardCounts,
  boardRoleId,
  bookingSegmentComplete,
  bookingSegment,
  bookingsInSegment,
  claimsSwipe,
  closedOffers,
  countsAfterTriage,
  folderForView,
  issuedApplicationIds,
  hasApplicantsBoard,
  opensOnBoard,
  parseBoardView,
  routeOpensBoard,
  scopeBookings,
  swipeAction,
  swipeDirectionAction,
  swipeTravel,
  SwipeActions,
  withoutOffers,
} from './project-board';

// isArchivedDraft comes from ./project-lifecycle, whose permission helpers
// reach ./api (and expo-constants) at import time. Nothing here needs it.
jest.mock('./api', () => ({ ApiError: class ApiError extends Error {} }));

type B = Pick<BookingView, 'status' | 'roleId' | 'applicationId'>;
const b = (status: BookingView['status'], roleId = 'r1', applicationId = `a-${status}-${roleId}`): B => ({
  status,
  roleId,
  applicationId,
});

describe('status to segment', () => {
  it('maps application statuses to their segment', () => {
    expect(applicationView('SUBMITTED', false)).toBe('new');
    expect(applicationView('SHORTLISTED', false)).toBe('shortlist');
    expect(applicationView('SHORTLISTED', true)).toBe('offers');
    expect(applicationView('BOOKED', false)).toBe('booked');
    expect(applicationView('REJECTED', false)).toBe('no');
    expect(applicationView('WITHDRAWN', false)).toBe('no');
  });

  it('maps booking statuses, leaving declined and cancelled off the board', () => {
    expect(bookingSegment('ISSUED')).toBe('offers');
    expect(bookingSegment('ACCEPTED')).toBe('booked');
    expect(bookingSegment('COMPLETED')).toBe('booked');
    expect(bookingSegment('DECLINED')).toBeNull();
    expect(bookingSegment('CANCELLED')).toBeNull();
  });

  it('reads the application folders only for the application views', () => {
    expect(folderForView('new')).toBe('to_review');
    expect(folderForView('shortlist')).toBe('shortlist');
    expect(folderForView('no')).toBe('no');
    expect(folderForView('offers')).toBeNull();
    expect(folderForView('booked')).toBeNull();
    expect(folderForView('closed')).toBeNull();
  });
});

describe('parseBoardView', () => {
  it('accepts segments, the Not this time view and the old folder names', () => {
    for (const segment of BOARD_SEGMENTS) expect(parseBoardView(segment)).toBe(segment);
    expect(parseBoardView('no')).toBe('no');
    expect(parseBoardView('closed')).toBe('closed');
    expect(parseBoardView('to_review')).toBe('new');
    expect(parseBoardView('booked')).toBe('booked');
  });

  it('falls back to New for anything else', () => {
    expect(parseBoardView(undefined)).toBe('new');
    expect(parseBoardView('tapes')).toBe('new');
    expect(parseBoardView(['offers'])).toBe('new');
  });
});

describe('scoping and lists', () => {
  const all = [b('ISSUED', 'r1'), b('ACCEPTED', 'r2'), b('COMPLETED', 'r1'), b('DECLINED', 'r1')];

  it('scopes bookings to a role, or keeps the project', () => {
    expect(scopeBookings(all, 'r1')).toHaveLength(3);
    expect(scopeBookings(all, null)).toHaveLength(4);
  });

  it('lists each booking in exactly one segment', () => {
    expect(bookingsInSegment(all, 'offers')).toEqual([all[0]]);
    expect(bookingsInSegment(all, 'booked')).toEqual([all[1], all[2]]);
  });

  it('keeps people with an offer out of the Shortlist list', () => {
    const issued = issuedApplicationIds([b('ISSUED', 'r1', 'x'), b('ACCEPTED', 'r1', 'y')]);
    expect([...issued]).toEqual(['x']);
    expect(withoutOffers([{ id: 'x' }, { id: 'z' }], issued)).toEqual([{ id: 'z' }]);
  });
});

describe('boardCounts', () => {
  const funnel = { submitted: 12, shortlisted: 7, booked: 1, rejected: 3 };

  it('counts each person once: offers leave the shortlist', () => {
    expect(boardCounts(funnel, [b('ISSUED'), b('ISSUED'), b('ACCEPTED'), b('COMPLETED'), b('CANCELLED')])).toEqual({
      new: 12,
      shortlist: 5,
      offers: 2,
      booked: 2,
      rejected: 3,
    });
  });

  it('falls back to the funnel for Booked when the bookings read failed, and leaves Shortlist blank', () => {
    // Shortlisted includes the people with an offer out: without the offers
    // there is no right number for the Shortlist segment.
    expect(boardCounts(funnel, null)).toEqual({ new: 12, shortlist: null, offers: null, booked: 1, rejected: 3 });
  });

  it('leaves capped counts blank, never a wrong number', () => {
    const items = [b('ISSUED'), b('ACCEPTED'), b('COMPLETED')];
    expect(boardCounts(funnel, items, { active: false, completed: true })).toEqual({
      new: 12,
      shortlist: null,
      offers: null,
      booked: 1,
      rejected: 3,
    });
    expect(boardCounts(funnel, items, { active: true, completed: false })).toEqual({
      new: 12,
      shortlist: 6,
      offers: 1,
      booked: 1,
      rejected: 3,
    });
    expect(boardCounts(null, items, { active: true, completed: false }).booked).toBeNull();
  });

  it('shows no numbers it does not know', () => {
    expect(boardCounts(null, null)).toEqual({ new: null, shortlist: null, offers: null, booked: null, rejected: null });
    expect(boardCounts(null, [b('ISSUED')])).toEqual({
      new: null,
      shortlist: null,
      offers: 1,
      booked: 0,
      rejected: null,
    });
  });

  it('never goes below zero when the two reads disagree', () => {
    expect(boardCounts({ ...funnel, shortlisted: 1 }, [b('ISSUED'), b('ISSUED')]).shortlist).toBe(0);
  });
});

describe('bookingSegmentComplete', () => {
  it('reads Offers from the active folder and Booked from both', () => {
    const reads = { active: true, completed: false };
    expect(bookingSegmentComplete('offers', reads)).toBe(true);
    expect(bookingSegmentComplete('booked', reads)).toBe(false);
    expect(bookingSegmentComplete('offers', { active: false, completed: true })).toBe(false);
    expect(bookingSegmentComplete('new', { active: false, completed: false })).toBe(true);
  });
});

describe('closedOffers', () => {
  it('keeps the declined and cancelled bookings only', () => {
    const all = [b('ISSUED'), b('DECLINED'), b('ACCEPTED'), b('CANCELLED'), b('COMPLETED')];
    expect(closedOffers(all).map((x) => x.status)).toEqual(['DECLINED', 'CANCELLED']);
  });
});

describe('countsAfterTriage', () => {
  const counts = { new: 3, shortlist: 1, offers: 0, booked: 0, rejected: 4 };

  it('moves a shortlisted person from New to Shortlist', () => {
    expect(countsAfterTriage(counts, SwipeActions.Shortlist)).toEqual({
      new: 2,
      shortlist: 2,
      offers: 0,
      booked: 0,
      rejected: 4,
    });
  });

  it('moves a Not this time person from New to Rejected', () => {
    expect(countsAfterTriage(counts, SwipeActions.Reject)).toEqual({
      new: 2,
      shortlist: 1,
      offers: 0,
      booked: 0,
      rejected: 5,
    });
  });

  it('rolls a refused swipe back', () => {
    for (const action of [SwipeActions.Shortlist, SwipeActions.Reject]) {
      expect(countsAfterTriage(countsAfterTriage(counts, action), action, true)).toEqual(counts);
    }
  });

  it('leaves unknown counts unknown', () => {
    const unknown = { new: null, shortlist: null, offers: null, booked: null, rejected: null };
    expect(countsAfterTriage(unknown, SwipeActions.Shortlist)).toEqual(unknown);
  });
});

describe('swipe', () => {
  const far = BOARD_SWIPE.COMMIT_DISTANCE + 1;

  it('shortlists toward the end edge and says Not this time toward the start, in English', () => {
    expect(swipeAction(far, false)).toBe(SwipeActions.Shortlist);
    expect(swipeAction(-far, false)).toBe(SwipeActions.Reject);
  });

  it('mirrors in Arabic (right to left)', () => {
    expect(swipeAction(-far, true)).toBe(SwipeActions.Shortlist);
    expect(swipeAction(far, true)).toBe(SwipeActions.Reject);
  });

  it("rubber-bands a reviewer's drag toward Not this time to a fifth of the row", () => {
    expect(swipeTravel(-300, false, 400, true)).toBe(-300);
    expect(swipeTravel(300, false, 400, false)).toBe(300);
    const pulled = swipeTravel(-1000, false, 400, false);
    expect(pulled).toBeLessThan(0);
    expect(Math.abs(pulled)).toBeLessThanOrEqual(400 * BOARD_SWIPE.BLOCKED_MAX_FRACTION);
    expect(Math.abs(swipeTravel(-20, false, 400, false))).toBeLessThan(20);
    expect(swipeTravel(1000, true, 400, false)).toBeGreaterThan(0);
    expect(swipeTravel(1000, true, 400, false)).toBeLessThanOrEqual(80);
    expect(swipeTravel(-50, false, 0, false)).toBe(0);
  });

  it('springs back below the commit distance', () => {
    expect(swipeAction(BOARD_SWIPE.COMMIT_DISTANCE - 1, false)).toBeNull();
    expect(swipeAction(0, true)).toBeNull();
  });

  it('names the pending action while dragging, and none at rest', () => {
    expect(swipeDirectionAction(5, false)).toBe(SwipeActions.Shortlist);
    expect(swipeDirectionAction(5, true)).toBe(SwipeActions.Reject);
    expect(swipeDirectionAction(0, false)).toBeNull();
  });

  it('claims only clear sideways drags', () => {
    expect(claimsSwipe(BOARD_SWIPE.DRAG_SLOP + 10, 2)).toBe(true);
    expect(claimsSwipe(BOARD_SWIPE.DRAG_SLOP, 0)).toBe(false);
    expect(claimsSwipe(40, 30)).toBe(false);
  });
});

describe('BOARD_HINT_KEYS', () => {
  it('has a hint for New, Shortlist and Offers', () => {
    expect(BOARD_HINT_KEYS.new).toBe('projects.board.hint.new');
    expect(BOARD_HINT_KEYS.shortlist).toBe('projects.board.hint.shortlist');
    expect(BOARD_HINT_KEYS.offers).toBe('projects.board.hint.offers');
    expect(BOARD_HINT_KEYS.booked).toBeNull();
  });
});

describe('opensOnBoard', () => {
  const role = { id: 'r1' } as never;

  it('opens live and closed projects with roles on the board', () => {
    expect(opensOnBoard({ status: 'PUBLISHED', roles: [role] })).toBe(true);
    expect(opensOnBoard({ status: 'CLOSED', roles: [role] })).toBe(true);
  });

  it('keeps drafts, reviews and role-less projects on the details view', () => {
    expect(opensOnBoard({ status: 'DRAFT', roles: [role] })).toBe(false);
    expect(opensOnBoard({ status: 'PENDING_REVIEW', roles: [role] })).toBe(false);
    expect(opensOnBoard({ status: 'REJECTED', roles: [role] })).toBe(false);
    expect(opensOnBoard({ status: 'PUBLISHED', roles: [] })).toBe(false);
  });
});

describe('hasApplicantsBoard', () => {
  const role = { id: 'r1' } as never;

  it('shows the board for live, closed and archived projects with roles', () => {
    expect(hasApplicantsBoard({ status: 'PUBLISHED', roles: [role] })).toBe(true);
    expect(hasApplicantsBoard({ status: 'CLOSED', roles: [role] })).toBe(true);
    expect(hasApplicantsBoard({ status: 'DRAFT', archivedAt: '2026-12-20T10:00:00.000Z', roles: [role] })).toBe(true);
  });

  it('has none for a draft never archived, or without roles', () => {
    expect(hasApplicantsBoard({ status: 'DRAFT', archivedAt: null, roles: [role] })).toBe(false);
    expect(hasApplicantsBoard({ status: 'DRAFT', roles: [role] })).toBe(false);
    expect(hasApplicantsBoard({ status: 'DRAFT', archivedAt: '2026-12-20T10:00:00.000Z', roles: [] })).toBe(false);
  });
});

describe('boardRoleId', () => {
  const roles = [{ id: 'a' }, { id: 'b' }];

  it('opens on the role asked for when the project has it', () => {
    expect(boardRoleId('b', roles)).toBe('b');
  });

  it('opens on all roles when none, an empty or an unknown role is asked for', () => {
    expect(boardRoleId(undefined, roles)).toBeNull();
    expect(boardRoleId('', roles)).toBeNull();
    expect(boardRoleId('gone', roles)).toBeNull();
  });

  it('always opens a one-role project on its role', () => {
    expect(boardRoleId(undefined, [{ id: 'only' }])).toBe('only');
  });
});

describe('routeOpensBoard — a project tap opens the project page', () => {
  const role = { id: 'r1' } as never;
  const live = { status: 'PUBLISHED' as const, roles: [role], archivedAt: null };

  it('opens the page when the link does not ask for the board', () => {
    expect(routeOpensBoard(live, {})).toBe(false);
  });

  it.each([{ board: '1' }, { segment: 'new' }, { roleId: '' }, { roleId: 'r1' }])(
    'opens the board when the link asks (%o) and there are applicants',
    (params) => {
      expect(routeOpensBoard(live, params)).toBe(true);
    },
  );

  it('never opens the board of a project talent could not apply to', () => {
    expect(routeOpensBoard({ status: 'DRAFT', roles: [role], archivedAt: null }, { board: '1' })).toBe(false);
    expect(routeOpensBoard({ status: 'PUBLISHED', roles: [], archivedAt: null }, { segment: 'new' })).toBe(false);
  });

  it('an archived draft with roles still shows its applicants when asked', () => {
    expect(routeOpensBoard({ status: 'DRAFT', roles: [role], archivedAt: '2026-12-01T00:00:00.000Z' }, { board: '1' })).toBe(
      true,
    );
  });
});
