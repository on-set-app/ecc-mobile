import type { ApplicationView } from '../shared/dto/application';
import type { BookingRolePreview, BookingView } from '../shared/dto/booking';
import type { ProjectStats, ProjectView } from '../shared/dto/project';
import { BookingStatuses, ProjectStatuses, ShootModes } from '../shared/enums';
import { daysBetween, toCalendarDay } from './calendar-days';
import { shootWindowDays } from './shoot-window';

// =============================================================================
// Producer Projects tab, "Needs you" (simplification step 4, design reference
// "ProducerProjects").
// -----------------------------------------------------------------------------
// One inset group at the top of the Projects tab with at most three rows,
// one per kind of thing waiting on the producer. Each row names the place it
// opens and its count is the number found there:
//
//   applicants  — the role with the most unseen applicants on a live project
//                 (ProjectStats.roles[].newCount): "12 new applicants ·
//                 Lead · Summer juice ad". Opens that role's New segment.
//   offers      — ISSUED bookings from the active folder, for the project
//                 with the most of them: "2 offers waiting for a reply ·
//                 Sent Tue and Wed · Summer juice ad". Opens Offers.
//   booking     — from ACCEPTED bookings: shoots whose last day has passed
//                 and still need marking complete come first (the producer
//                 has to act); otherwise the next shoot within a week
//                 ("Shoot tomorrow · Mona Adel · Lead · Giza"). Opens the
//                 booking, or the Booked segment when several wait.
//
// Each row stands alone: a failed read drops its row, not the others, and
// with nothing waiting the group is not drawn.
// =============================================================================

/** Applicant faces on the "new applicants" row. */
export const TODAY_FACES = 3;
/** One applicants page to find unseen faces among the newest. */
export const TODAY_FACE_SCAN_LIMIT = 20;
/** Active bookings: 50 a page (the API max), up to 3 pages. */
export const TODAY_PAGE_LIMIT = 50;
export const TODAY_MAX_PAGES = 3;
/** An upcoming shoot shows when its next day is at most this many days away. */
export const SHOOT_SOON_DAYS = 7;
/** Sent days within this many days are written as a weekday ("Tue"). */
export const SENT_WEEKDAY_WINDOW_DAYS = 6;

export const NeedsYouKinds = {
  Applicants: 'applicants',
  Offers: 'offers',
  Shoot: 'shoot',
  Complete: 'complete',
} as const;
export type NeedsYouKind = (typeof NeedsYouKinds)[keyof typeof NeedsYouKinds];

// -----------------------------------------------------------------------------
// New applicants
// -----------------------------------------------------------------------------

export interface ApplicantsNeed {
  kind: typeof NeedsYouKinds.Applicants;
  projectId: string;
  projectTitle: string;
  roleId: string;
  roleTitle: string;
  count: number;
}

/**
 * The role, on a live project, with the most unseen applicants. Ties keep the
 * server's order (projects newest first, roles in creation order). Null when
 * no live role has any.
 */
export function newApplicantsNeed(
  projects: readonly ProjectView[],
  stats: readonly ProjectStats[],
): ApplicantsNeed | null {
  const live = new Map(
    projects.filter((p) => p.status === ProjectStatuses.PUBLISHED).map((p) => [p.id, p]),
  );
  let best: ApplicantsNeed | null = null;
  for (const s of stats) {
    const project = live.get(s.projectId);
    if (!project) continue;
    for (const role of s.roles) {
      if (role.newCount <= 0) continue;
      if (best === null || role.newCount > best.count) {
        best = {
          kind: NeedsYouKinds.Applicants,
          projectId: project.id,
          projectTitle: project.title,
          roleId: role.roleId,
          roleTitle: role.title,
          count: role.newCount,
        };
      }
    }
  }
  return best;
}

// -----------------------------------------------------------------------------
// Offers waiting for a reply
// -----------------------------------------------------------------------------

export interface OffersNeed {
  kind: typeof NeedsYouKinds.Offers;
  projectId: string;
  projectTitle: string;
  /** Set when every offer counted sits on one role: the board opens on it. */
  roleId: string | null;
  count: number;
  /** The distinct days the offers went out, `YYYY-MM-DD` ascending (platform time). */
  sentDays: string[];
}

/**
 * ISSUED offers, for the project with the most of them (first seen wins a
 * tie). The count is that project's, because that is where the row opens.
 */
export function offersNeed(bookings: readonly BookingView[]): OffersNeed | null {
  const byProject = new Map<string, BookingView[]>();
  for (const b of bookings) {
    if (b.status !== BookingStatuses.ISSUED || !b.role) continue;
    const list = byProject.get(b.role.projectId);
    if (list) list.push(b);
    else byProject.set(b.role.projectId, [b]);
  }
  let best: BookingView[] | null = null;
  for (const list of byProject.values()) {
    if (best === null || list.length > best.length) best = list;
  }
  if (!best) return null;
  const first = best[0];
  const role = first.role as BookingRolePreview;
  const roles = new Set(best.map((b) => b.roleId));
  const sentDays = [...new Set(best.map((b) => toCalendarDay(new Date(b.issuedAt))))].sort();
  return {
    kind: NeedsYouKinds.Offers,
    projectId: role.projectId,
    projectTitle: role.projectTitle,
    roleId: roles.size === 1 ? first.roleId : null,
    count: best.length,
    sentDays,
  };
}

/** Whether a sent day is recent enough to be written as a weekday. */
export function sentDayIsThisWeek(day: string, today: string): boolean {
  const ago = daysBetween(day, today);
  return ago >= 0 && ago <= SENT_WEEKDAY_WINDOW_DAYS;
}

// -----------------------------------------------------------------------------
// Shoots coming up, bookings to mark complete
// -----------------------------------------------------------------------------

type ShootFields = Pick<BookingRolePreview, 'shootMode' | 'shootDays' | 'shootStart' | 'shootEnd'>;

/** The first and last calendar day of a role's shoot, or null without dates. */
export function shootBounds(role: ShootFields): { first: string; last: string } | null {
  if (role.shootMode === ShootModes.Days) {
    const days = shootWindowDays(role);
    if (days.length > 0) return { first: days[0], last: days[days.length - 1] };
  }
  if (!role.shootStart) return null;
  const first = role.shootStart.slice(0, 10);
  const last = (role.shootEnd ?? role.shootStart).slice(0, 10);
  return { first, last: last < first ? first : last };
}

/** The next shoot day on or after `today`, or null when the shoot is over. */
export function nextShootDay(role: ShootFields, today: string): string | null {
  if (role.shootMode === ShootModes.Days) {
    const days = shootWindowDays(role);
    if (days.length > 0) return days.find((d) => d >= today) ?? null;
  }
  const bounds = shootBounds(role);
  if (!bounds || bounds.last < today) return null;
  return bounds.first >= today ? bounds.first : today;
}

export interface BookingRef {
  bookingId: string;
  projectId: string;
  roleId: string;
  talentName: string;
  roleTitle: string;
  projectTitle: string;
  city: string;
}

export interface ShootNeed extends BookingRef {
  kind: typeof NeedsYouKinds.Shoot;
  /** The shoot day, `YYYY-MM-DD`. */
  day: string;
  /** 0 = today, 1 = tomorrow. */
  daysAway: number;
}

export interface CompleteNeed {
  kind: typeof NeedsYouKinds.Complete;
  count: number;
  /** The booking that ended first: the one the row names (and opens, alone). */
  first: BookingRef;
  /** Every booking waiting sits on this project, or null when they spread. */
  projectId: string | null;
  /** …and on this role. */
  roleId: string | null;
}

function refOf(b: BookingView): BookingRef | null {
  if (!b.role || !b.talent) return null;
  return {
    bookingId: b.id,
    projectId: b.role.projectId,
    roleId: b.roleId,
    talentName: b.talent.displayName,
    roleTitle: b.role.title,
    projectTitle: b.role.projectTitle,
    city: b.role.city,
  };
}

/**
 * The booking row: accepted bookings whose shoot is over and need marking
 * complete, else the soonest shoot within SHOOT_SOON_DAYS. `today` is the
 * platform calendar day (todayCalendarDay()).
 */
export function bookingNeed(
  bookings: readonly BookingView[],
  today: string,
): ShootNeed | CompleteNeed | null {
  const done: { ref: BookingRef; last: string }[] = [];
  let soonest: ShootNeed | null = null;
  for (const b of bookings) {
    if (b.status !== BookingStatuses.ACCEPTED || !b.role) continue;
    const ref = refOf(b);
    const bounds = shootBounds(b.role);
    if (!ref || !bounds) continue;
    if (bounds.last < today) {
      done.push({ ref, last: bounds.last });
      continue;
    }
    const day = nextShootDay(b.role, today);
    if (day === null) continue;
    const daysAway = daysBetween(today, day);
    if (daysAway > SHOOT_SOON_DAYS) continue;
    if (soonest === null || day < soonest.day) {
      soonest = { kind: NeedsYouKinds.Shoot, ...ref, day, daysAway };
    }
  }
  if (done.length > 0) {
    // Oldest first; the sort is stable, so equal days keep the server order.
    done.sort((a, b) => (a.last < b.last ? -1 : a.last > b.last ? 1 : 0));
    const projects = new Set(done.map((d) => d.ref.projectId));
    const roles = new Set(done.map((d) => d.ref.roleId));
    const oneProject = projects.size === 1;
    return {
      kind: NeedsYouKinds.Complete,
      count: done.length,
      first: done[0].ref,
      projectId: oneProject ? done[0].ref.projectId : null,
      roleId: oneProject && roles.size === 1 ? done[0].ref.roleId : null,
    };
  }
  return soonest;
}

// -----------------------------------------------------------------------------
// The group
// -----------------------------------------------------------------------------

export type NeedsYouRow = ApplicantsNeed | OffersNeed | ShootNeed | CompleteNeed;

/**
 * The rows in their fixed order (applicants, offers, booking), leaving out
 * each one that is null: nothing waiting, or its read failed. An empty list
 * means the group is not drawn.
 */
export function buildNeedsYou(parts: {
  applicants: ApplicantsNeed | null;
  offers: OffersNeed | null;
  booking: ShootNeed | CompleteNeed | null;
}): NeedsYouRow[] {
  return [parts.applicants, parts.offers, parts.booking].filter(
    (row): row is NeedsYouRow => row !== null,
  );
}

// -----------------------------------------------------------------------------
// Faces
// -----------------------------------------------------------------------------

export interface ApplicantFace {
  id: string;
  name: string;
  photoUrl: string | null;
}

export interface FacesPick {
  faces: ApplicantFace[];
  /**
   * True when the faces are applicants the producer has not seen
   * (producerSeenAt null). False when the server sends no seen signal, so
   * they are only the latest applicants and the row must say so.
   */
  unseen: boolean;
}

/**
 * Up to `max` distinct applicants for the faces stack, newest first: the
 * unseen ones when the server says which are unseen, else the latest.
 */
export function pickApplicantFaces(
  applications: readonly ApplicationView[],
  max: number = TODAY_FACES,
): FacesPick {
  const hasSignal = applications.some((a) => a.producerSeenAt !== undefined);
  const pool = hasSignal ? applications.filter((a) => a.producerSeenAt === null) : applications;
  const seen = new Set<string>();
  const faces: ApplicantFace[] = [];
  for (const app of pool) {
    const talent = app.talent;
    if (!talent || seen.has(talent.id)) continue;
    seen.add(talent.id);
    faces.push({ id: talent.id, name: talent.displayName, photoUrl: talent.primaryPhotoUrl });
    if (faces.length === max) break;
  }
  return { faces, unseen: hasSignal };
}

/**
 * The faces stack: up to TODAY_FACES discs, the last one a "+N" disc when
 * more applicants wait than faces fit ("SA, MK, +10" for 12). Returns the
 * faces to draw and N (0 = no "+" disc).
 */
export function facesStack(
  faces: readonly ApplicantFace[],
  total: number,
  max: number = TODAY_FACES,
): { faces: ApplicantFace[]; more: number } {
  if (faces.length === 0) return { faces: [], more: 0 };
  if (total <= max && faces.length >= total) return { faces: faces.slice(0, total), more: 0 };
  const shown = faces.slice(0, max - 1);
  return { faces: shown, more: Math.max(0, total - shown.length) };
}
