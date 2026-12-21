import type { ProjectView } from '../shared/dto/project';
import { ProjectStatuses } from '../shared/enums';

import { parseCloseBlockers, type CloseBlockers } from './close-blockers';
import { PROJECT_ERROR_CODES } from './project-error-codes';
import { firstPublishedAtOf } from './role-removal';

// =============================================================================
// Project lifecycle — Archive and Finish (UX B3b, "Archive and finish a
// project"), as Project settings offers them.
// -----------------------------------------------------------------------------
//   Archive  POST /projects/:id/archive  PUBLISHED → DRAFT with archivedAt set
//            (off every talent surface; submit sends it back to review).
//   Finish   POST /projects/:id/close    PUBLISHED, or a DRAFT / REJECTED that
//            was ever published (archived, or a refused live edit) → CLOSED.
//            Idempotent on CLOSED.
// Both refuse over a live booking (409 PROJECT_HAS_LIVE_BOOKINGS, params
// { liveBookingCount, blockers[] }), and a state the server will not move
// from is 409 PROJECT_INVALID_TRANSITION. The server is the authority; these
// only decide which rows Project settings shows and how a refusal is said.
//
// A server without B3b has no archive route and closes only PUBLISHED
// projects. It also never sends the `archivedAt` key, so the key's presence
// (even as null) is how the app knows the server can archive and finish a
// draft; without it only Finish on a live project is offered.
// =============================================================================

const NOT_FOUND_STATUS = 404;

type LifecycleFields = Pick<ProjectView, 'status'> & {
  readonly archivedAt?: string | null;
  readonly firstPublishedAt?: string | null;
};

/** The server sent `archivedAt` (even null): it can archive, and finish a draft. */
export function serverHasArchive(project: object): boolean {
  return 'archivedAt' in project;
}

/** A draft the producer archived from live. `archivedAt` is read only on DRAFT. */
export function isArchivedDraft(project: LifecycleFields): boolean {
  return project.status === ProjectStatuses.DRAFT && typeof project.archivedAt === 'string';
}

/** Archive is offered on a live project only, by a server that can archive. */
export function canArchive(project: LifecycleFields): boolean {
  return project.status === ProjectStatuses.PUBLISHED && serverHasArchive(project);
}

/**
 * Finish is offered on a live project (any server), and, by a server that
 * can archive, on a draft or a project needing changes that was ever
 * published. An archived draft was published by definition, so `archivedAt`
 * alone is enough (a server may send it without `firstPublishedAt`). A
 * CLOSED project is already finished (the server answers 200 unchanged, so
 * there is nothing to offer).
 */
export function canFinish(project: LifecycleFields): boolean {
  if (project.status === ProjectStatuses.PUBLISHED) return true;
  if (!serverHasArchive(project)) return false;
  if (isArchivedDraft(project)) return true;
  if (project.status === ProjectStatuses.DRAFT || project.status === ProjectStatuses.REJECTED) {
    return firstPublishedAtOf(project) !== null;
  }
  return false;
}

/**
 * Delete is for a draft (or needs-changes project) that never went out:
 * never published and not archived (an archived draft was published, and
 * the server refuses to delete it).
 */
export function isDeletableDraft(project: LifecycleFields): boolean {
  return (
    (project.status === ProjectStatuses.DRAFT || project.status === ProjectStatuses.REJECTED) &&
    firstPublishedAtOf(project) === null &&
    !isArchivedDraft(project)
  );
}

/**
 * Whether Project settings has anything to offer: editing (live, draft or
 * needs changes), Finish, Archive or Delete. A project in review or a
 * finished one has none, so its entry points are hidden.
 */
export function hasProjectSettings(project: LifecycleFields): boolean {
  const editable =
    project.status === ProjectStatuses.PUBLISHED ||
    project.status === ProjectStatuses.DRAFT ||
    project.status === ProjectStatuses.REJECTED;
  return editable || canFinish(project) || canArchive(project) || isDeletableDraft(project);
}

/** The status key a label is read from: archived drafts say so. */
export type ProjectStatusKey = ProjectView['status'] | 'ARCHIVED';

export function projectStatusKey(project: LifecycleFields): ProjectStatusKey {
  return isArchivedDraft(project) ? 'ARCHIVED' : project.status;
}

export type LifecycleRefusal =
  | { readonly kind: 'live-bookings'; readonly blockers: CloseBlockers }
  /** A live-booking refusal whose payload could not be read: say it without names. */
  | { readonly kind: 'live-bookings-unnamed' }
  | { readonly kind: 'invalid-transition' }
  /** 404: the project is gone, or the server has no such route (before B3b). */
  | { readonly kind: 'not-found' }
  | { readonly kind: 'other' };

/**
 * How an archive or finish failure is said. Matched structurally (`code`)
 * so this stays testable without `api.ts`.
 */
export function lifecycleRefusal(error: unknown): LifecycleRefusal {
  const { code, status } =
    typeof error === 'object' && error !== null
      ? (error as { code?: unknown; status?: unknown })
      : { code: undefined, status: undefined };
  if (code === PROJECT_ERROR_CODES.HasLiveBookings) {
    const blockers = parseCloseBlockers(error);
    return blockers ? { kind: 'live-bookings', blockers } : { kind: 'live-bookings-unnamed' };
  }
  if (code === PROJECT_ERROR_CODES.InvalidTransition) return { kind: 'invalid-transition' };
  if (status === NOT_FOUND_STATUS) return { kind: 'not-found' };
  return { kind: 'other' };
}

/**
 * After an invalid-transition refusal and a re-read: whether the project
 * moved meanwhile (say so), or is where it was, so the action cannot be done
 * to it yet (say that instead). `after` is null when the re-read failed:
 * nothing is known, so the generic "it changed" line stands.
 */
export function invalidTransitionMoved(
  before: ProjectView['status'],
  after: ProjectView['status'] | null,
): boolean {
  return after === null || after !== before;
}
