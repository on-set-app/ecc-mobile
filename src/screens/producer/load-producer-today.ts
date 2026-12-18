import { listProjectApplications } from '@/src/lib/application-client';
import { listProducerBookings } from '@/src/lib/booking-client';
import { todayCalendarDay } from '@/src/lib/calendar-days';
import { collectPages } from '@/src/lib/collect-pages';
import {
  bookingNeed,
  newApplicantsNeed,
  offersNeed,
  pickApplicantFaces,
  TODAY_FACE_SCAN_LIMIT,
  TODAY_MAX_PAGES,
  TODAY_PAGE_LIMIT,
  type ApplicantsNeed,
  type CompleteNeed,
  type FacesPick,
  type OffersNeed,
  type ShootNeed,
} from '@/src/lib/producer-today';
import type { ProjectStats, ProjectView } from '@/src/shared/dto/project';

// =============================================================================
// The reads behind the Projects tab's "Needs you" rows (the decisions are in
// src/lib/producer-today.ts). Each row is read on its own and settles on its
// own: a failure leaves that row null (not shown) and never takes another
// with it. `stats` is null when the stats read failed: the applicants row
// needs it, the bookings rows do not.
//
// Reads: the stats the tab already has, one to_review page of the chosen role
// for its faces, and the active bookings (ISSUED + ACCEPTED), which feed both
// the offers row and the shoot / mark-complete row. No summary endpoint is
// needed for these three rows. The bookings read is capped (TODAY_MAX_PAGES);
// when it stops short, `bookingsComplete` is false and the rows drop their
// numbers rather than print a count that may be short.
// =============================================================================

export interface ApplicantsNeedWithFaces extends ApplicantsNeed {
  faces: FacesPick;
}

export interface NeedsYouData {
  applicants: ApplicantsNeedWithFaces | null;
  offers: OffersNeed | null;
  booking: ShootNeed | CompleteNeed | null;
  /** False when the active bookings ran past the page cap. */
  bookingsComplete: boolean;
}

const NO_FACES: FacesPick = { faces: [], unseen: false };

async function loadApplicants(
  projects: readonly ProjectView[],
  stats: readonly ProjectStats[],
): Promise<ApplicantsNeedWithFaces | null> {
  const need = newApplicantsNeed(projects, stats);
  if (!need) return null;
  // Faces are decoration: a failed read keeps the row with an icon instead.
  const faces = await listProjectApplications(need.projectId, {
    folder: 'to_review',
    roleId: need.roleId,
    sort: 'NEWEST',
    limit: TODAY_FACE_SCAN_LIMIT,
  })
    .then((result) => pickApplicantFaces(result.items))
    .catch(() => NO_FACES);
  return { ...need, faces };
}

export async function loadNeedsYou(
  projects: readonly ProjectView[],
  stats: readonly ProjectStats[] | null,
  now: Date = new Date(),
): Promise<NeedsYouData> {
  const [applicants, active] = await Promise.allSettled([
    stats ? loadApplicants(projects, stats) : Promise.resolve(null),
    collectPages(
      (cursor) => listProducerBookings({ folder: 'active', limit: TODAY_PAGE_LIMIT, cursor }),
      TODAY_MAX_PAGES,
    ),
  ]);
  const bookings = active.status === 'fulfilled' ? active.value.items : null;
  return {
    applicants: applicants.status === 'fulfilled' ? applicants.value : null,
    offers: bookings ? offersNeed(bookings) : null,
    booking: bookings ? bookingNeed(bookings, todayCalendarDay(now)) : null,
    bookingsComplete: active.status === 'fulfilled' ? active.value.complete : true,
  };
}
