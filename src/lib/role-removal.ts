import type { ProjectView, RoleView } from '../shared/dto/project';
import { ProjectStatuses } from '../shared/enums';

import { ROLE_ERROR_CODES } from './role-error-codes';

// =============================================================================
// Role removal — Delete or Close, and when neither.
// -----------------------------------------------------------------------------
// Decision (QA 2026-11-02): a role on a call that was ever published, or that
// holds any application, can never be hard-deleted (the server answers 409
// ROLE_NOT_DELETABLE). The owner closes it instead: it stops taking
// applications and its history stays. Delete is only for a role that never
// went anywhere.
// =============================================================================

export type RoleRemovalAction = 'delete' | 'close' | 'none';

/** `firstPublishedAt` arrives with the backend's delete guard; absent reads as "never". */
export function firstPublishedAtOf(project: unknown): string | null {
  const value = (project as { firstPublishedAt?: unknown } | null)?.firstPublishedAt;
  return typeof value === 'string' ? value : null;
}

export function roleRemovalAction(
  project: Pick<ProjectView, 'status'>,
  role: Pick<RoleView, 'closedAt'>,
): RoleRemovalAction {
  if (role.closedAt) return 'none';
  if (
    project.status === ProjectStatuses.CLOSED ||
    project.status === ProjectStatuses.PENDING_REVIEW
  ) {
    return 'none';
  }
  if (project.status === ProjectStatuses.PUBLISHED) return 'close';
  return firstPublishedAtOf(project) ? 'close' : 'delete';
}

/** The server refused a delete because the role has history: offer Close. */
export function isRoleNotDeletable(err: { readonly code?: string }): boolean {
  return err.code === ROLE_ERROR_CODES.NotDeletable;
}
