import type { ProjectView } from '../shared/dto/project';
import { ProjectStatuses, type ProjectStatus } from '../shared/enums';

// =============================================================================
// Project segments (ON-SET Phase 9) — Live / Drafts / Finished.
// -----------------------------------------------------------------------------
// Five statuses, three shelves. The mapping is here rather than inline in the
// screen because the segment counts, the list contents and the empty states
// all have to agree: a "Live 3" tab that opens onto two projects is a bug the
// producer reads as lost work.
//
// Partitioned on the client, not by refetching per segment. `GET /projects/me`
// takes one status, and Drafts is three of them — three round trips to
// render one screen, with counts that drift between them. A producer has tens
// of projects, so one list is the cheaper and the more consistent answer.
// =============================================================================

export const PROJECT_SEGMENTS = ['live', 'drafts', 'finished'] as const;
export type ProjectSegment = (typeof PROJECT_SEGMENTS)[number];

export const DEFAULT_PROJECT_SEGMENT: ProjectSegment = 'live';

/** A `?segment=` route param, or null when it names no shelf. */
export function parseProjectSegment(value: unknown): ProjectSegment | null {
  return typeof value === 'string' && (PROJECT_SEGMENTS as readonly string[]).includes(value)
    ? (value as ProjectSegment)
    : null;
}

/**
 * Which shelf a status sits on.
 *
 * PENDING_REVIEW and REJECTED join DRAFT under "drafts" — the shelf means
 * "not out there yet", and in all three cases the next move is the
 * producer's. The status badge on each card carries the distinction, so the
 * shelf does not have to.
 */
export function segmentOf(status: ProjectStatus): ProjectSegment {
  switch (status) {
    case ProjectStatuses.PUBLISHED:
      return 'live';
    case ProjectStatuses.CLOSED:
      return 'finished';
    case ProjectStatuses.DRAFT:
    case ProjectStatuses.PENDING_REVIEW:
    case ProjectStatuses.REJECTED:
      return 'drafts';
    default: {
      // A status the client does not know about is not live and not
      // finished — the safest shelf is the one the producer is already
      // looking through for things to act on.
      return 'drafts';
    }
  }
}

/**
 * Finished projects read best by when work ENDED, not when the project was
 * drafted — a shoot planned in January and wrapped in June belongs at the
 * top of the list the day it wraps.
 *
 * `closedAt` is null on CLOSED rows that predate the column, so those fall
 * back to `createdAt` rather than sorting to the bottom forever.
 */
function finishedSortKey(project: ProjectView): string {
  return project.closedAt ?? project.createdAt;
}

export type ProjectsBySegment = Record<ProjectSegment, ProjectView[]>;

/**
 * Split one list into the three shelves, preserving the server's order
 * within Live and Drafts (newest first) and re-sorting Finished by closure.
 */
export function partitionProjects(projects: readonly ProjectView[]): ProjectsBySegment {
  const out: ProjectsBySegment = { live: [], drafts: [], finished: [] };
  for (const project of projects) {
    out[segmentOf(project.status)].push(project);
  }
  // Descending: b before a. ISO-8601 is fixed-width, so lexicographic
  // comparison is chronological — no Date parsing, no timezone to get wrong.
  out.finished.sort((a, b) => (finishedSortKey(a) < finishedSortKey(b) ? 1 : -1));
  return out;
}
