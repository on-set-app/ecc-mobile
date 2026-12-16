import type { ApplicationView } from '../shared/dto/application';
import type { BookingView } from '../shared/dto/booking';
import type { ProjectStats } from '../shared/dto/project';
import { BookingStatuses } from '../shared/enums';

// =============================================================================
// Producer home, round 4 (design canvas "Producer Home B"): the "Today" rows.
// -----------------------------------------------------------------------------
// Counts sit at the end of a row, never as big tiles. Everything comes from
// reads the Projects tab already makes or the existing clients:
//   New applicants  — Σ ProjectStats.newCount (unseen live applications)
//   Tapes to review — Σ RoleStats.withTape (live applications carrying a
//                     submitted self-tape; the API has no "unwatched" count)
//   Offers pending  — ISSUED bookings from the producer's active folder
// A row with nothing in it is not shown.
// =============================================================================

/** Applicant faces on the "New applicants" row. */
export const TODAY_FACES = 3;
/** One page of the active bookings folder is enough to count open offers. */
export const TODAY_BOOKINGS_LIMIT = 50;

export interface ProducerTodayCounts {
  newApplicants: number;
  /** The project with the most new applicants: where the row opens. */
  newApplicantsProjectId: string | null;
  tapesToReview: number;
  tapesProjectId: string | null;
}

function projectWithMost(
  rows: readonly { projectId: string; n: number }[],
): string | null {
  let best: { projectId: string; n: number } | null = null;
  for (const row of rows) {
    if (row.n > 0 && (best === null || row.n > best.n)) best = row;
  }
  return best?.projectId ?? null;
}

export function producerTodayCounts(stats: readonly ProjectStats[]): ProducerTodayCounts {
  const fresh = stats.map((s) => ({ projectId: s.projectId, n: s.newCount }));
  const tapes = stats.map((s) => ({
    projectId: s.projectId,
    n: s.roles.reduce((sum, role) => sum + role.withTape, 0),
  }));
  return {
    newApplicants: fresh.reduce((sum, row) => sum + row.n, 0),
    newApplicantsProjectId: projectWithMost(fresh),
    tapesToReview: tapes.reduce((sum, row) => sum + row.n, 0),
    tapesProjectId: projectWithMost(tapes),
  };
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

/** Up to `max` distinct applicants, in list order, for the faces stack. */
export function applicantFaces(
  applications: readonly ApplicationView[],
  max: number = TODAY_FACES,
): ApplicantFace[] {
  const seen = new Set<string>();
  const faces: ApplicantFace[] = [];
  for (const app of applications) {
    const talent = app.talent;
    if (!talent || seen.has(talent.id)) continue;
    seen.add(talent.id);
    faces.push({ id: talent.id, name: talent.displayName, photoUrl: talent.primaryPhotoUrl });
    if (faces.length === max) break;
  }
  return faces;
}

/** True when no Today row has anything to say. */
export function isProducerTodayEmpty(counts: ProducerTodayCounts, offers: number): boolean {
  return counts.newApplicants === 0 && counts.tapesToReview === 0 && offers === 0;
}
