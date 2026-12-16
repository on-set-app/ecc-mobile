import { listProjectApplications } from '@/src/lib/application-client';
import { listProducerBookings } from '@/src/lib/booking-client';
import { collectPages } from '@/src/lib/collect-pages';
import {
  newApplicantsRow,
  pendingOfferCount,
  pickApplicantFaces,
  tapeCandidateProjects,
  tapesToReviewRow,
  TODAY_FACE_SCAN_LIMIT,
  TODAY_MAX_PAGES,
  TODAY_PAGE_LIMIT,
  TODAY_TAPE_PROJECTS,
  type TapesRow,
} from '@/src/lib/producer-today';
import type { ProjectStats, ProjectView } from '@/src/shared/dto/project';
import { ProjectStatuses } from '@/src/shared/enums';

import type { NewApplicantsInfo } from './ProducerToday';

// =============================================================================
// The reads behind the producer's Today rows (src/lib/producer-today.ts has
// the decisions). Each row is read on its own and settles on its own: a
// failure leaves that row null (not shown) and never takes another with it.
// `stats` is null when the stats read failed: the applicant and tape rows
// need it, the offers row does not.
// =============================================================================

export interface ProducerTodayData {
  newApplicants: NewApplicantsInfo | null;
  newApplicantsProjectId: string | null;
  tapes: TapesRow | null;
  offers: number | null;
}

async function loadNewApplicants(
  projects: readonly ProjectView[],
  stats: readonly ProjectStats[],
  live: ReadonlySet<string>,
): Promise<{ info: NewApplicantsInfo; projectId: string } | null> {
  const row = newApplicantsRow(stats, live);
  if (!row) return null;
  const title = projects.find((p) => p.id === row.projectId)?.title ?? '';
  // Faces are decoration: a failed read keeps the row with an icon instead.
  const pick = await listProjectApplications(row.projectId, {
    folder: 'to_review',
    sort: 'NEWEST',
    limit: TODAY_FACE_SCAN_LIMIT,
  })
    .then((result) => pickApplicantFaces(result.items))
    .catch(() => ({ faces: [], unseen: false }));
  return {
    projectId: row.projectId,
    info: { count: row.count, projectTitle: title, faces: pick.faces, facesUnseen: pick.unseen },
  };
}

async function loadTapes(
  stats: readonly ProjectStats[],
  live: ReadonlySet<string>,
): Promise<TapesRow> {
  const candidates = tapeCandidateProjects(stats, live, TODAY_TAPE_PROJECTS + 1);
  const read = candidates.slice(0, TODAY_TAPE_PROJECTS);
  const folders = await Promise.all(
    read.map(async (projectId) => {
      const result = await collectPages(
        (cursor) =>
          listProjectApplications(projectId, {
            folder: 'to_review',
            sort: 'TRUST',
            limit: TODAY_PAGE_LIMIT,
            cursor,
          }),
        TODAY_MAX_PAGES,
      );
      return { projectId, items: result.items, complete: result.complete };
    }),
  );
  return tapesToReviewRow(folders, candidates.length <= TODAY_TAPE_PROJECTS);
}

export async function loadProducerToday(
  projects: readonly ProjectView[],
  stats: readonly ProjectStats[] | null,
): Promise<ProducerTodayData> {
  const live = new Set(
    projects.filter((p) => p.status === ProjectStatuses.PUBLISHED).map((p) => p.id),
  );
  const [fresh, tapes, offers] = await Promise.allSettled([
    stats ? loadNewApplicants(projects, stats, live) : Promise.reject(new Error('no stats')),
    stats ? loadTapes(stats, live) : Promise.reject(new Error('no stats')),
    collectPages(
      (cursor) => listProducerBookings({ folder: 'active', limit: TODAY_PAGE_LIMIT, cursor }),
      TODAY_MAX_PAGES,
    ),
  ]);
  const freshValue = fresh.status === 'fulfilled' ? fresh.value : null;
  return {
    newApplicants: freshValue?.info ?? null,
    newApplicantsProjectId: freshValue?.projectId ?? null,
    tapes: tapes.status === 'fulfilled' ? tapes.value : null,
    offers: offers.status === 'fulfilled' ? pendingOfferCount(offers.value.items) : null,
  };
}
