import type { ProjectView } from '../shared/dto/project';
import { ProjectPermissions, ProjectStatuses, type ProjectPermission } from '../shared/enums';

import { parseCloseBlockers, type CloseBlockers } from './close-blockers';
import { PROJECT_ERROR_CODES } from './project-error-codes';
import { isProjectTeamRefusal, projectAllows, projectPermissionOf } from './project-team';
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
//
// Project team (UX phase B6, contract B6 and its addendum): the caller's
// permission narrows these further (the `may…` helpers below). Archive and
// Finish are PROJECT_CLOSE (owner only), Delete is PROJECT_DELETE (owner
// only), edits are PROJECT_EDIT / ROLE_EDIT, and Submit is PROJECT_SUBMIT,
// except that only the owner re-publishes a draft they archived (an editor's
// submit there answers 403 PROJECT_PERMISSION_DENIED). A project without
// `myPermission` (a server without teams) is the caller's own.
// =============================================================================

const NOT_FOUND_STATUS = 404;

type LifecycleFields = Pick<ProjectView, 'status'> & {
  readonly archivedAt?: string | null;
  readonly firstPublishedAt?: string | null;
  readonly myPermission?: ProjectPermission;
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

/** A live, draft or needs-changes project: the states edits are saved in. */
function isEditableState(project: LifecycleFields): boolean {
  return (
    project.status === ProjectStatuses.PUBLISHED ||
    project.status === ProjectStatuses.DRAFT ||
    project.status === ProjectStatuses.REJECTED
  );
}

/** Edit the project, its dates and its address: PROJECT_EDIT, in an editable state. */
export function mayEditProject(project: LifecycleFields): boolean {
  return isEditableState(project) && projectAllows(project, 'PROJECT_EDIT');
}

/**
 * Submit for review (publish): PROJECT_SUBMIT on a draft. A draft the owner
 * archived is re-published by the owner only (addendum to contract B6): an
 * editor may still edit it, but gets no Submit there.
 */
export function maySubmitProject(project: LifecycleFields): boolean {
  if (project.status !== ProjectStatuses.DRAFT) return false;
  if (!projectAllows(project, 'PROJECT_SUBMIT')) return false;
  return !isArchivedDraft(project) || projectPermissionOf(project) === ProjectPermissions.Owner;
}

/**
 * An archived draft the caller may edit but not publish again (an editor):
 * the screens say that the owner publishes it, instead of offering Submit.
 */
export function archivedDraftAwaitsOwner(project: LifecycleFields): boolean {
  return isArchivedDraft(project) && projectAllows(project, 'PROJECT_EDIT') && !maySubmitProject(project);
}

/** Finish, offered (canFinish) and allowed: PROJECT_CLOSE, owner only. */
export function mayFinish(project: LifecycleFields): boolean {
  return canFinish(project) && projectAllows(project, 'PROJECT_CLOSE');
}

/** Archive, offered (canArchive) and allowed: PROJECT_CLOSE, owner only. */
export function mayArchive(project: LifecycleFields): boolean {
  return canArchive(project) && projectAllows(project, 'PROJECT_CLOSE');
}

/** Delete a never-published draft: PROJECT_DELETE, owner only. */
export function mayDeleteDraft(project: LifecycleFields): boolean {
  return isDeletableDraft(project) && projectAllows(project, 'PROJECT_DELETE');
}

/**
 * Whether Project settings has anything to offer the caller: editing the
 * project or its roles (live, draft or needs changes), Finish, Archive or
 * Delete, each as their permission allows. A project in review or a
 * finished one has none, and neither has a project the caller may only
 * look at (a reviewer or a viewer), so its entry points are hidden.
 */
export function hasProjectSettings(project: LifecycleFields): boolean {
  const edits =
    isEditableState(project) && (projectAllows(project, 'PROJECT_EDIT') || projectAllows(project, 'ROLE_EDIT'));
  return edits || mayFinish(project) || mayArchive(project) || mayDeleteDraft(project);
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
  /**
   * 403 PROJECT_PERMISSION_DENIED / PROJECT_OWNER_UNAVAILABLE (UX phase B6):
   * the caller's standing changed under the screen. Said in the shared calm
   * line, then the screen reads the project again.
   */
  | { readonly kind: 'team' }
  /** 404: the project is gone, or the server has no such route (before B3b). */
  | { readonly kind: 'not-found' }
  | { readonly kind: 'other' };

/**
 * How an archive or finish failure is said. Matched structurally (`code`,
 * `status`), never by the ApiError class, so plain objects test it.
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
  if (isProjectTeamRefusal(error)) return { kind: 'team' };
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

/** Said when a submit is refused as a wrong state and the re-read shows it went out. */
export const SUBMIT_ALREADY_SENT_KEY = 'projects.review.errors.alreadySubmitted';
/** Said when it is still a draft: it changed meanwhile (the owner archived it, say). */
export const SUBMIT_CHANGED_KEY = 'projects.lifecycle.invalidTransition';

/**
 * After a submit's 409 PROJECT_INVALID_TRANSITION and a re-read: the project
 * already left Drafts (sent from another device: "already submitted"), or it
 * is still a draft that changed under the request (the owner archived it
 * while an editor's submit was in flight: "changed in the meantime", and the
 * screen then shows it as it is). `after` is null when the re-read failed.
 */
export function submitInvalidTransitionKey(after: LifecycleFields | null): string {
  return after !== null && after.status === ProjectStatuses.DRAFT ? SUBMIT_CHANGED_KEY : SUBMIT_ALREADY_SENT_KEY;
}
