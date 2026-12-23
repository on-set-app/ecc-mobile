// =============================================================================
// Applicant queue — "Applicant 3 of 24", and the arrows that move between them.
// -----------------------------------------------------------------------------
// A producer reviewing a shortlist works through it in order. Making them
// back out to the list between every applicant is the difference between
// triaging twenty people and giving up after five.
//
// The queue lives in a module-level slot rather than in navigation params
// because a page of ids is 50 cuids — 1.5kB of URL — and because the detail
// screen needs to know the FOLDER TOTAL, which is not derivable from the
// loaded page.
//
// The two counts are deliberately different things and both are shown
// honestly:
//   - `ids` is what has actually been loaded and can be walked to.
//   - `total` is how many exist in this folder, from the stats aggregate.
// When total > ids.length the pager says "3 of 24" and simply stops at 20 —
// it never claims the producer has reached the end of a list they have not.
// =============================================================================

import { ApplicationStatuses, type ApplicationFolder, type ApplicationStatus } from '../shared/enums';

/**
 * Which statuses each applicant folder holds. Mirrors the backend's
 * FOLDER_TO_STATUSES — the client needs it to answer "did this action move
 * them out of the list I am walking", which the server is never asked.
 */
const FOLDER_STATUSES: Record<ApplicationFolder, readonly ApplicationStatus[]> = {
  to_review: [ApplicationStatuses.SUBMITTED],
  shortlist: [ApplicationStatuses.SHORTLISTED],
  booked: [ApplicationStatuses.BOOKED],
  // "No" is one bucket holding both producer-rejected and talent-withdrawn.
  no: [ApplicationStatuses.REJECTED, ApplicationStatuses.WITHDRAWN],
};

/**
 * Has an applicant left the folder being walked?
 *
 * Rejecting from To review moves them out; rejecting from No does not. The
 * distinction matters because Next must never land on someone who is no
 * longer in this list — and must not skip someone who still is.
 */
export function leavesFolder(
  folder: ApplicationFolder,
  status: ApplicationStatus,
): boolean {
  return !FOLDER_STATUSES[folder].includes(status);
}

export interface ApplicantQueue {
  /** Identifies which list this is, so a stale queue is never walked. */
  readonly projectId: string;
  readonly roleId: string | null;
  readonly folder: ApplicationFolder;
  /** Ordered application ids, exactly as the list rendered them. */
  readonly ids: readonly string[];
  /** How many exist in this folder — may exceed `ids.length`. */
  readonly total: number;
}

export interface QueuePosition {
  /** 1-based, for display. */
  readonly index: number;
  readonly total: number;
  readonly prevId: string | null;
  readonly nextId: string | null;
  /** True when there are more in the folder than were loaded. */
  readonly hasUnloaded: boolean;
}

let current: ApplicantQueue | null = null;

/** Called by the list screen every time it renders a page. */
export function setApplicantQueue(queue: ApplicantQueue): void {
  current = queue;
}

export function clearApplicantQueue(): void {
  current = null;
}

export function getApplicantQueue(): ApplicantQueue | null {
  return current;
}

/**
 * Where this application sits, or null when it is not in the current queue.
 *
 * Returning null is the important case: a producer who reaches an applicant
 * from a notification or a deep link is not walking a list, and showing them
 * "Applicant 1 of 24" from a queue they never opened would be a fiction.
 */
export function positionOf(
  queue: ApplicantQueue | null,
  applicationId: string,
): QueuePosition | null {
  if (!queue) return null;
  const at = queue.ids.indexOf(applicationId);
  if (at === -1) return null;
  return {
    index: at + 1,
    // The folder total, not the loaded count — but never smaller than what
    // we hold, in case the aggregate and the list raced.
    total: Math.max(queue.total, queue.ids.length),
    prevId: at > 0 ? queue.ids[at - 1] : null,
    nextId: at < queue.ids.length - 1 ? queue.ids[at + 1] : null,
    hasUnloaded: queue.total > queue.ids.length,
  };
}

/**
 * Drop an id from the queue without disturbing the rest.
 *
 * Acting on an applicant (shortlist, reject, unshortlist) moves them out of
 * the folder being walked. Leaving them in the queue would let Next land on
 * someone who is no longer in this list; rebuilding the queue would lose the
 * producer's place. `total` drops with them so the pager stays truthful.
 */
export function removeFromQueue(applicationId: string): void {
  if (!current) return;
  if (!current.ids.includes(applicationId)) return;
  current = {
    ...current,
    ids: current.ids.filter((id) => id !== applicationId),
    total: Math.max(0, current.total - 1),
  };
}

/** Whether a queue still describes the list the caller is looking at. */
export function queueMatches(
  queue: ApplicantQueue | null,
  projectId: string,
  roleId: string | null,
  folder: ApplicationFolder,
): boolean {
  if (!queue) return false;
  return (
    queue.projectId === projectId && queue.roleId === roleId && queue.folder === folder
  );
}

/**
 * Put an id back where it was (Undo, or a decision the server refused), so
 * the producer can walk to them again. A queue that is no longer the one
 * they were taken from (the producer opened another list) is left alone.
 */
export function restoreToQueue(
  applicationId: string,
  index: number,
  from: Pick<ApplicantQueue, 'projectId' | 'roleId' | 'folder'>,
): void {
  if (!current || !queueMatches(current, from.projectId, from.roleId, from.folder)) return;
  if (current.ids.includes(applicationId)) return;
  const ids = [...current.ids];
  ids.splice(Math.max(0, Math.min(index, ids.length)), 0, applicationId);
  current = { ...current, ids, total: current.total + 1 };
}
