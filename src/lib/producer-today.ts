import type { ApplicationView } from '../shared/dto/application';
import type { BookingView } from '../shared/dto/booking';
import type { ProjectStats } from '../shared/dto/project';
import { BookingStatuses } from '../shared/enums';

// =============================================================================
// Producer home, round 4 (design canvas "Producer Home B"): the "Today" rows.
// -----------------------------------------------------------------------------
// Counts sit at the end of a row, never as big tiles, and each count is the
// number the row opens onto. Only LIVE (published) projects count: a closed
// or finished call has nothing waiting on the producer today.
//
//   New applicants  — the live project with the most unseen applications
//                     (ProjectStats.newCount). The row names that project and
//                     shows ITS count, because that is where it opens.
//   Self-tapes      — applications still in a To review folder that carry a
//                     submitted self-tape (ApplicationView.hasTape), read from
//                     the folders of the live projects whose stats show any
//                     tape. RoleStats.withTape alone also counts shortlisted
//                     and booked people and never goes down, so it only
//                     picks which folders to read.
//   Offers pending  — ISSUED bookings from the producer's active folder.
//
// Each row stands alone: a failed read drops its row, not the others.
// =============================================================================

/** Applicant faces on the "New applicants" row. */
export const TODAY_FACES = 3;
/** One applicants page to find unseen faces among the newest. */
export const TODAY_FACE_SCAN_LIMIT = 20;
/** Active bookings / To-review folders: 50 a page (the API max), up to 3 pages each. */
export const TODAY_PAGE_LIMIT = 50;
export const TODAY_MAX_PAGES = 3;
/** At most this many projects' To-review folders are read for the tape count. */
export const TODAY_TAPE_PROJECTS = 5;

export interface NewApplicantsRow {
  projectId: string;
  count: number;
}

/** The live project with the most unseen applicants, or null when none has any. */
export function newApplicantsRow(
  stats: readonly ProjectStats[],
  liveProjectIds: ReadonlySet<string>,
): NewApplicantsRow | null {
  let best: NewApplicantsRow | null = null;
  for (const s of stats) {
    if (!liveProjectIds.has(s.projectId) || s.newCount <= 0) continue;
    if (best === null || s.newCount > best.count) best = { projectId: s.projectId, count: s.newCount };
  }
  return best;
}

/**
 * Live projects whose stats show any applicant with a tape, most tapes
 * first, capped. Their To-review folders are what the tape row reads.
 */
export function tapeCandidateProjects(
  stats: readonly ProjectStats[],
  liveProjectIds: ReadonlySet<string>,
  max: number = TODAY_TAPE_PROJECTS,
): string[] {
  return stats
    .filter((s) => liveProjectIds.has(s.projectId))
    .map((s) => ({ id: s.projectId, n: s.roles.reduce((sum, r) => sum + r.withTape, 0) }))
    .filter((row) => row.n > 0)
    .sort((a, b) => b.n - a.n)
    .slice(0, max)
    .map((row) => row.id);
}

export interface TapesRow {
  /** Self-tapes waiting in To review across the folders read. */
  count: number;
  /** The project holding the most of them: where the row opens. */
  projectId: string | null;
  /** False when a folder hit the page cap or more projects had tapes than were read. */
  complete: boolean;
}

/** Count To-review applications with a submitted tape, per project read. */
export function tapesToReviewRow(
  folders: readonly { projectId: string; items: readonly ApplicationView[]; complete: boolean }[],
  allCandidatesRead: boolean,
): TapesRow {
  let count = 0;
  let best: { projectId: string; n: number } | null = null;
  let complete = allCandidatesRead;
  for (const folder of folders) {
    const n = folder.items.filter((a) => a.hasTape).length;
    count += n;
    if (!folder.complete) complete = false;
    if (n > 0 && (best === null || n > best.n)) best = { projectId: folder.projectId, n };
  }
  return { count, projectId: best?.projectId ?? null, complete };
}

/** Offers the producer sent that talent has not answered yet. */
export function pendingOfferCount(bookings: readonly BookingView[]): number {
  return bookings.filter((b) => b.status === BookingStatuses.ISSUED).length;
}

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
