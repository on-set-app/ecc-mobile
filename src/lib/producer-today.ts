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
//   Offers pending  — ISSUED bookings from the producer's active folder.
//
// Each row stands alone: a failed read drops its row, not the others.
// =============================================================================

/** Applicant faces on the "New applicants" row. */
export const TODAY_FACES = 3;
/** One applicants page to find unseen faces among the newest. */
export const TODAY_FACE_SCAN_LIMIT = 20;
/** Active bookings: 50 a page (the API max), up to 3 pages. */
export const TODAY_PAGE_LIMIT = 50;
export const TODAY_MAX_PAGES = 3;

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
