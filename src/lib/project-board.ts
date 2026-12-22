import type { BookingView } from '../shared/dto/booking';
import { isArchivedDraft } from './project-lifecycle';
import { BOARD_SWIPE, claimsSwipe } from './swipe';
import type { FunnelCounts, ProjectView } from '../shared/dto/project';
import {
  ApplicationStatuses,
  BookingStatuses,
  ProjectStatuses,
  type ApplicationFolder,
  type ApplicationStatus,
  type BookingStatus,
} from '../shared/enums';

// =============================================================================
// Project board (simplification step 4, the design's project board).
// -----------------------------------------------------------------------------
// A project opens on its applicants, one role at a time, in four segments:
//
//   New        — the to_review folder (SUBMITTED)
//   Shortlist  — the shortlist folder (SHORTLISTED) minus the people with an
//                offer out: they are under Offers
//   Offers     — ISSUED bookings on the project, filtered to the role
//   Booked     — ACCEPTED and COMPLETED bookings: the only place a project's
//                bookings appear (the producer Bookings tab is retired)
//
// "Not this time" (REJECTED + WITHDRAWN) is the fifth view, the last segment
// on the board, labelled Rejected (UI/UX step 4b); the project's cancelled and declined
// bookings stay one tap away in "…" (read-only, a sixth). Everything here is pure so the
// mapping, the counts and the swipe rules are unit-tested.
// =============================================================================

/**
 * Whether a project opens on its board: once talent could apply (live or
 * closed) and it has a role to show. Drafts, projects in review or needing
 * changes, and role-less ones open on the project details instead.
 */
export function opensOnBoard(project: Pick<ProjectView, 'status' | 'roles'>): boolean {
  const hadCall =
    project.status === ProjectStatuses.PUBLISHED || project.status === ProjectStatuses.CLOSED;
  return hadCall && project.roles.length > 0;
}

/**
 * Whether a project has applicants to show on the board: a live or closed
 * one, and an archived draft (archived from live, its applications keep
 * their state). An archived draft still opens on its details, where its
 * next step is; its Roles list opens the board with BOARD_PARAM_ON.
 */
export function hasApplicantsBoard(
  project: Pick<ProjectView, 'status' | 'roles'> & { readonly archivedAt?: string | null },
): boolean {
  return opensOnBoard(project) || (isArchivedDraft(project) && project.roles.length > 0);
}

/** The `board` route param that opens a project on its applicants board. */
export const BOARD_PARAM_ON = '1';

/** The /projects/[id] params that ask for the board rather than the project page. */
export interface BoardRouteParams {
  readonly board?: string;
  readonly segment?: string;
  readonly roleId?: string;
}

/**
 * Whether /projects/[id] shows the applicants board. A project tap opens the
 * project page (its details, roles and "…" menu); the board opens when the
 * link asks for it (`board=1`, a `segment` or a `roleId`: the page's
 * Applicants and Bookings rows, the Needs you rows, the old
 * /projects/[id]/applications route) and the project has applicants to show.
 */
export function routeOpensBoard(
  project: Pick<ProjectView, 'status' | 'roles'> & { readonly archivedAt?: string | null },
  params: BoardRouteParams,
): boolean {
  const asked = params.board === BOARD_PARAM_ON || params.segment !== undefined || params.roleId !== undefined;
  return asked && hasApplicantsBoard(project);
}

export const BOARD_SEGMENTS = ['new', 'shortlist', 'offers', 'booked'] as const;
export type BoardSegment = (typeof BOARD_SEGMENTS)[number];

export const BoardSegments = {
  New: 'new',
  Shortlist: 'shortlist',
  Offers: 'offers',
  Booked: 'booked',
} as const satisfies Record<string, BoardSegment>;

/** The Not this time folder: the board's last segment. */
export const NOT_THIS_TIME_VIEW = 'no';
/** Cancelled and declined bookings: reached from "…", read-only. */
export const CLOSED_OFFERS_VIEW = 'closed';
export type BoardView = BoardSegment | typeof NOT_THIS_TIME_VIEW | typeof CLOSED_OFFERS_VIEW;

export const DEFAULT_BOARD_VIEW: BoardView = BoardSegments.New;

/** Views listed from the applications endpoint, and their folder. */
const VIEW_FOLDERS: Partial<Record<BoardView, ApplicationFolder>> = {
  new: 'to_review',
  shortlist: 'shortlist',
  no: 'no',
};

/** The application folder a view reads, or null for a bookings view. */
export function folderForView(view: BoardView): ApplicationFolder | null {
  return VIEW_FOLDERS[view] ?? null;
}

/** Old `folder` values (the applicants screen's params) → the board view. */
const LEGACY_FOLDER_VIEWS: Record<ApplicationFolder, BoardView> = {
  to_review: BoardSegments.New,
  shortlist: BoardSegments.Shortlist,
  booked: BoardSegments.Booked,
  no: NOT_THIS_TIME_VIEW,
};

/**
 * A `segment` (or the old `folder`) route param → a view. Anything unknown
 * falls back to New, where a producer would start anyway.
 */
export function parseBoardView(value: unknown): BoardView {
  if (typeof value !== 'string') return DEFAULT_BOARD_VIEW;
  if ((BOARD_SEGMENTS as readonly string[]).includes(value)) return value as BoardSegment;
  if (value === NOT_THIS_TIME_VIEW) return NOT_THIS_TIME_VIEW;
  if (value === CLOSED_OFFERS_VIEW) return CLOSED_OFFERS_VIEW;
  if (Object.prototype.hasOwnProperty.call(LEGACY_FOLDER_VIEWS, value)) {
    return LEGACY_FOLDER_VIEWS[value as ApplicationFolder];
  }
  return DEFAULT_BOARD_VIEW;
}

/**
 * Where an application sits on the board. `hasIssuedOffer`: an ISSUED
 * booking exists for it (the application itself stays SHORTLISTED).
 */
export function applicationView(status: ApplicationStatus, hasIssuedOffer: boolean): BoardView {
  switch (status) {
    case ApplicationStatuses.SUBMITTED:
      return BoardSegments.New;
    case ApplicationStatuses.SHORTLISTED:
      return hasIssuedOffer ? BoardSegments.Offers : BoardSegments.Shortlist;
    case ApplicationStatuses.BOOKED:
      return BoardSegments.Booked;
    case ApplicationStatuses.REJECTED:
    case ApplicationStatuses.WITHDRAWN:
    default:
      return NOT_THIS_TIME_VIEW;
  }
}

/** Where a booking sits on the board; declined and cancelled ones are off it. */
export function bookingSegment(status: BookingStatus): BoardSegment | null {
  switch (status) {
    case BookingStatuses.ISSUED:
      return BoardSegments.Offers;
    case BookingStatuses.ACCEPTED:
    case BookingStatuses.COMPLETED:
      return BoardSegments.Booked;
    default:
      return null;
  }
}

/** Bookings that ended without a shoot: the talent declined, or it was cancelled. */
export function closedOffers<T extends Pick<BookingView, 'status'>>(bookings: readonly T[]): T[] {
  return bookings.filter(
    (b) => b.status === BookingStatuses.DECLINED || b.status === BookingStatuses.CANCELLED,
  );
}

/** One role's bookings, or the whole project's when `roleId` is null. */
export function scopeBookings<T extends Pick<BookingView, 'roleId'>>(
  bookings: readonly T[],
  roleId: string | null,
): T[] {
  return roleId ? bookings.filter((b) => b.roleId === roleId) : [...bookings];
}

/** The bookings a segment lists, in the order given. */
export function bookingsInSegment<T extends Pick<BookingView, 'status'>>(
  bookings: readonly T[],
  segment: BoardSegment,
): T[] {
  return bookings.filter((b) => bookingSegment(b.status) === segment);
}

/** Applications with an offer out: they belong under Offers, not Shortlist. */
export function issuedApplicationIds(
  bookings: readonly Pick<BookingView, 'status' | 'applicationId'>[],
): Set<string> {
  return new Set(
    bookings.filter((b) => b.status === BookingStatuses.ISSUED).map((b) => b.applicationId),
  );
}

/** The Shortlist list: everyone in the folder without an offer out. */
export function withoutOffers<T extends { id: string }>(
  applications: readonly T[],
  issued: ReadonlySet<string>,
): T[] {
  return applications.filter((a) => !issued.has(a.id));
}

/** Each segment's count, and the Not this time folder's (the fifth segment). */
export type BoardCounts = Record<BoardSegment, number | null> & { rejected: number | null };

/**
 * Whether each bookings read reached its end (collectPages' `complete`): the
 * board reads a bounded number of pages per folder. Offers come from the
 * active folder; Booked from active (ACCEPTED) and completed.
 */
export interface BookingReads {
  active: boolean;
  completed: boolean;
}

export const WHOLE_READS: BookingReads = { active: true, completed: true };

/** Whether a bookings segment's list is the whole of it (else capped). */
export function bookingSegmentComplete(segment: BoardSegment, reads: BookingReads): boolean {
  if (segment === BoardSegments.Offers) return reads.active;
  if (segment === BoardSegments.Booked) return reads.active && reads.completed;
  return true;
}

/** The role a board opens on: the one asked for when it exists, else all roles (null). */
export function boardRoleId(
  requested: string | undefined | null,
  roles: readonly { id: string }[],
): string | null {
  if (roles.length === 1) return roles[0].id;
  if (requested && roles.some((r) => r.id === requested)) return requested;
  return null;
}

/**
 * The numbers on the four segments, for the role in scope (or the project).
 *
 * `funnel` is the stats row (null while loading or when it failed); `bookings`
 * the scoped bookings (null while loading or when that read failed), and
 * `reads` whether each folder was read to its end. Offers counts ISSUED
 * bookings and Shortlist leaves those people out, so each person is counted
 * once: without a whole offers count, Shortlist has none either. Booked
 * counts bookings when they are all known (the list it opens onto), else the
 * funnel. Null = no number on the segment, never a wrong one.
 */
export function boardCounts(
  funnel: FunnelCounts | null,
  bookings: readonly Pick<BookingView, 'status'>[] | null,
  reads: BookingReads = WHOLE_READS,
): BoardCounts {
  const offers =
    bookings && reads.active ? bookingsInSegment(bookings, BoardSegments.Offers).length : null;
  const booked =
    bookings && bookingSegmentComplete(BoardSegments.Booked, reads)
      ? bookingsInSegment(bookings, BoardSegments.Booked).length
      : (funnel?.booked ?? null);
  return {
    new: funnel ? funnel.submitted : null,
    shortlist: funnel && offers !== null ? Math.max(0, funnel.shortlisted - offers) : null,
    offers,
    booked,
    rejected: funnel ? funnel.rejected : null,
  };
}

/**
 * Counts after a swipe, before the server answers: the person leaves New,
 * and joins Shortlist when shortlisted, Not this time when not. `undo` reverses it when the server
 * refuses (the rollback), leaving other changes made meanwhile in place.
 */
export function countsAfterTriage(
  counts: BoardCounts,
  action: SwipeAction,
  undo: boolean = false,
): BoardCounts {
  const step = undo ? 1 : -1;
  const next = { ...counts };
  if (next.new !== null) next.new = Math.max(0, next.new + step);
  if (action === SwipeActions.Shortlist && next.shortlist !== null) {
    next.shortlist = Math.max(0, next.shortlist - step);
  }
  if (action === SwipeActions.Reject && next.rejected !== null) {
    next.rejected = Math.max(0, next.rejected - step);
  }
  return next;
}

/** The hint line under a segment's list (locale keys); null for none. */
export const BOARD_HINT_KEYS: Readonly<Record<BoardView, string | null>> = {
  new: 'projects.board.hint.new',
  shortlist: 'projects.board.hint.shortlist',
  offers: 'projects.board.hint.offers',
  booked: null,
  no: null,
  closed: null,
};

// -----------------------------------------------------------------------------
// Swipe on New rows
// -----------------------------------------------------------------------------
// Toward the row's END edge shortlists, toward its START says Not this time:
// in English (left to right) that is right and left, as the hint says; in
// Arabic (right to left) the gesture mirrors with the layout. The app keeps
// the native surface left to right (src/i18n/direction.ts), so the touch
// deltas are physical and the reading direction is applied here.
// -----------------------------------------------------------------------------

export const SwipeActions = {
  Shortlist: 'shortlist',
  Reject: 'reject',
} as const;
export type SwipeAction = (typeof SwipeActions)[keyof typeof SwipeActions];

// The thresholds live in src/lib/swipe.ts (shared with Saved talent);
// re-exported so the board's imports keep working.
export { BOARD_SWIPE, claimsSwipe };

/** The action a horizontal drag points at, whatever its length. */
export function swipeDirectionAction(dx: number, isRtl: boolean): SwipeAction | null {
  if (dx === 0) return null;
  const towardEnd = isRtl ? dx < 0 : dx > 0;
  return towardEnd ? SwipeActions.Shortlist : SwipeActions.Reject;
}

/**
 * How far the row follows a drag. Toward a direction it can't take (a
 * reviewer's Not this time) it rubber-bands: it eases toward, and never
 * passes, BLOCKED_MAX_FRACTION of the row's width.
 */
export function swipeTravel(dx: number, isRtl: boolean, width: number, rejects: boolean): number {
  if (rejects || swipeDirectionAction(dx, isRtl) !== SwipeActions.Reject) return dx;
  const limit = width * BOARD_SWIPE.BLOCKED_MAX_FRACTION;
  if (limit <= 0) return 0;
  return Math.sign(dx) * limit * (1 - Math.exp(-Math.abs(dx) / limit));
}

/** The action a released drag commits, or null when it springs back. */
export function swipeAction(
  dx: number,
  isRtl: boolean,
  commitDistance: number = BOARD_SWIPE.COMMIT_DISTANCE,
): SwipeAction | null {
  if (Math.abs(dx) < commitDistance) return null;
  return swipeDirectionAction(dx, isRtl);
}
