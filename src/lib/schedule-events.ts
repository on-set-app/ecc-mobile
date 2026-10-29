import type { ShootMode } from '../shared/enums';

import { expandRange, toCalendarDay } from './calendar-days';
import { shootWindowDays } from './shoot-window';

// =============================================================================
// Schedule events (ON-SET Phase 8) — what the availability calendar plots.
// -----------------------------------------------------------------------------
// Four kinds of mark, from four sources the client already fetches:
//
//   shoot       an ACCEPTED booking's project window — a real commitment
//   application a pending application's project window — a maybe
//   deadline    a saved call's closing instant — a single day
//   blocked     a day the talent marked themselves unavailable
//
// Two rules the indexing follows, both of them the same rule the server
// follows, because a calendar that disagrees with the conflict check is a
// second source of truth:
//
//   1. **Only ACCEPTED bookings are shoots.** An ISSUED offer is not a
//      commitment, and the server's conflict check ignores it too. Plotting
//      it would put a dot on a day nothing would ever warn about.
//   2. **No dates, no dot.** A project with no shootStart cannot be plotted,
//      and inventing a position for it would be the calendar's version of
//      reporting UNKNOWN as NONE. The screen says so instead.
// =============================================================================

export type ScheduleEventKind = 'shoot' | 'application' | 'deadline' | 'blocked';

export interface ScheduleEvent {
  kind: ScheduleEventKind;
  /** Stable within a day's list — used as the React key. */
  id: string;
  title: string;
  subtitle: string | null;
  /** Where tapping the row goes. Null for a blocked day, which has no subject. */
  roleId: string | null;
  bookingId: string | null;
}

/** The subset of a booking this module reads. */
export interface ScheduleBooking {
  id: string;
  status: string;
  role: {
    id: string;
    title: string;
    projectTitle: string;
    shootStart: string | null;
    shootEnd: string | null;
    /** DAYS: the shoot is exactly shootDays; RANGE (or absent): start..end. */
    shootMode?: ShootMode | null;
    shootDays?: readonly string[] | null;
  } | null;
}

/** The subset of an application this module reads. */
export interface ScheduleApplication {
  id: string;
  status: string;
  role: {
    id: string;
    title: string;
    projectTitle: string;
    shootStart: string | null;
    shootEnd: string | null;
    /** DAYS: the shoot is exactly shootDays; RANGE (or absent): start..end. */
    shootMode?: ShootMode | null;
    shootDays?: readonly string[] | null;
  } | null;
}

/** The subset of a saved role this module reads. */
export interface ScheduleSavedRole {
  id: string;
  title: string;
  project: { title: string; applyDeadline: string | null };
}

export interface ScheduleSources {
  bookings: readonly ScheduleBooking[];
  applications: readonly ScheduleApplication[];
  savedRoles: readonly ScheduleSavedRole[];
  blockedDays: readonly string[];
}

/**
 * Statuses that put a shoot on the calendar.
 *
 * The server's conflict check counts ACCEPTED only, because a finished job
 * cannot clash with anything — it is in the past. The calendar adds COMPLETED
 * so the months behind you are not blank, which changes nothing about what
 * warns: a past window can never overlap a future candidate.
 */
const COMMITTED_BOOKING_STATUSES = new Set(['ACCEPTED', 'COMPLETED']);

/**
 * Application statuses still in play, from ApplicationStatusValues. A rejected
 * or withdrawn call is not a plan.
 *
 * BOOKED is excluded on purpose rather than forgotten: once an application
 * becomes a booking, the booking carries the day, and counting both would
 * draw two dots for one job.
 */
const LIVE_APPLICATION_STATUSES = new Set(['SUBMITTED', 'SHORTLISTED']);

/** The schedule fields of a role this module reads. */
interface ScheduleWindow {
  shootStart: string | null;
  shootEnd: string | null;
  shootMode?: ShootMode | null;
  shootDays?: readonly string[] | null;
}

/**
 * The days a project window covers, in platform time.
 *
 * A DAYS project covers exactly its listed days — never the gaps between
 * them, or the calendar would paint days the talent is actually free.
 *
 * A missing end means a one-day shoot — the same reading the server takes, so
 * a single-day booking blocks exactly the day it happens on rather than
 * nothing at all.
 */
function windowDays(window: ScheduleWindow): string[] {
  const listed = shootWindowDays(window);
  if (listed.length > 0) return listed;
  const { shootStart, shootEnd } = window;
  if (!shootStart) return [];
  const start = toCalendarDay(new Date(shootStart));
  const end = shootEnd ? toCalendarDay(new Date(shootEnd)) : start;
  return expandRange(start, end < start ? start : end);
}

/**
 * Build a day → events index.
 *
 * A Map keyed by `YYYY-MM-DD` rather than a sorted array: the grid asks
 * "what is on the 14th" 42 times per month render, and a linear scan per cell
 * turns a month into a few thousand comparisons for no reason.
 *
 * Events are appended in kind order (shoots first) so a day's dot row reads
 * consistently — commitments before maybes, everywhere.
 */
export function buildScheduleIndex(
  sources: ScheduleSources,
): Map<string, ScheduleEvent[]> {
  const index = new Map<string, ScheduleEvent[]>();

  const add = (day: string, event: ScheduleEvent): void => {
    const existing = index.get(day);
    if (existing) existing.push(event);
    else index.set(day, [event]);
  };

  for (const booking of sources.bookings) {
    if (!COMMITTED_BOOKING_STATUSES.has(booking.status)) continue;
    const role = booking.role;
    if (!role) continue;
    for (const day of windowDays(role)) {
      add(day, {
        kind: 'shoot',
        id: `shoot:${booking.id}`,
        title: role.title,
        subtitle: role.projectTitle,
        roleId: role.id,
        bookingId: booking.id,
      });
    }
  }

  for (const application of sources.applications) {
    if (!LIVE_APPLICATION_STATUSES.has(application.status)) continue;
    const role = application.role;
    if (!role) continue;
    for (const day of windowDays(role)) {
      add(day, {
        kind: 'application',
        id: `application:${application.id}`,
        title: role.title,
        subtitle: role.projectTitle,
        roleId: role.id,
        bookingId: null,
      });
    }
  }

  for (const saved of sources.savedRoles) {
    const deadline = saved.project.applyDeadline;
    if (!deadline) continue;
    add(toCalendarDay(new Date(deadline)), {
      kind: 'deadline',
      id: `deadline:${saved.id}`,
      title: saved.title,
      subtitle: saved.project.title,
      roleId: saved.id,
      bookingId: null,
    });
  }

  for (const day of sources.blockedDays) {
    add(day, {
      kind: 'blocked',
      id: `blocked:${day}`,
      title: '',
      subtitle: null,
      roleId: null,
      bookingId: null,
    });
  }

  return index;
}

/** The distinct kinds on a day, in render order. Drives the dot row. */
export function dotKinds(
  events: readonly ScheduleEvent[] | undefined,
): ScheduleEventKind[] {
  if (!events || events.length === 0) return [];
  const order: ScheduleEventKind[] = [
    'shoot',
    'application',
    'deadline',
    'blocked',
  ];
  return order.filter((kind) => events.some((event) => event.kind === kind));
}

/** True when the talent has marked this day unavailable. */
export function isBlocked(
  index: Map<string, ScheduleEvent[]>,
  day: string,
): boolean {
  return (index.get(day) ?? []).some((event) => event.kind === 'blocked');
}

/**
 * How many of the plotted sources could not be plotted at all.
 *
 * Surfaced on the screen rather than swallowed: a calendar that silently
 * omits four undated applications looks like a calendar with nothing on it.
 */
export function undatedCount(sources: ScheduleSources): number {
  const bookings = sources.bookings.filter(
    (b) =>
      COMMITTED_BOOKING_STATUSES.has(b.status) && b.role && !b.role.shootStart,
  ).length;
  const applications = sources.applications.filter(
    (a) =>
      LIVE_APPLICATION_STATUSES.has(a.status) && a.role && !a.role.shootStart,
  ).length;
  return bookings + applications;
}
