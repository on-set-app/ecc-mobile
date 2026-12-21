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
// =============================================================================

type LifecycleFields = Pick<ProjectView, 'status'> & {
  readonly archivedAt?: string | null;
  readonly firstPublishedAt?: string | null;
};

/** A draft the producer archived from live. `archivedAt` is read only on DRAFT. */
export function isArchivedDraft(project: LifecycleFields): boolean {
  return project.status === ProjectStatuses.DRAFT && typeof project.archivedAt === 'string';
}

/** Archive is offered on a live project only. */
export function canArchive(project: LifecycleFields): boolean {
  return project.status === ProjectStatuses.PUBLISHED;
}

/**
 * Finish is offered on a live project and on a draft or a project needing
 * changes that was ever published. An archived draft was published by
 * definition, so `archivedAt` alone is enough (a server may send it without
 * `firstPublishedAt`). A CLOSED project is already finished (the server
 * answers 200 unchanged, so there is nothing to offer).
 */
export function canFinish(project: LifecycleFields): boolean {
  if (project.status === ProjectStatuses.PUBLISHED) return true;
  if (isArchivedDraft(project)) return true;
  if (project.status === ProjectStatuses.DRAFT || project.status === ProjectStatuses.REJECTED) {
    return firstPublishedAtOf(project) !== null;
  }
  return false;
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
  | { readonly kind: 'other' };

/**
 * How an archive or finish failure is said. Matched structurally (`code`)
 * so this stays testable without `api.ts`.
 */
export function lifecycleRefusal(error: unknown): LifecycleRefusal {
  const code =
    typeof error === 'object' && error !== null ? (error as { code?: unknown }).code : undefined;
  if (code === PROJECT_ERROR_CODES.HasLiveBookings) {
    const blockers = parseCloseBlockers(error);
    return blockers ? { kind: 'live-bookings', blockers } : { kind: 'live-bookings-unnamed' };
  }
  if (code === PROJECT_ERROR_CODES.InvalidTransition) return { kind: 'invalid-transition' };
  return { kind: 'other' };
}
