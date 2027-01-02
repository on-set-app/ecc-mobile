import type {
  CreateProjectCoverUrlInput,
  ProjectCoverUrlView,
  CreateProjectInput,
  ListMyProjectsQuery,
  MarkApplicationsSeenInput,
  MarkApplicationsSeenResult,
  ProjectStats,
  ProjectView,
  SubmitProjectBody,
  ReopenApplicationsInput,
  UpdateProjectInput,
} from '../shared/dto/project';
import { apiRequest } from './api';
import { thenBadgesChanged } from './badge-events';

// Producer-side project SDK. Admin endpoints stay off the mobile client —
// moderation will live on a future admin web console / CLI.

export { PROJECT_ERROR_CODES, type ProjectErrorCode } from './project-error-codes';

export function createProject(input: CreateProjectInput): Promise<ProjectView> {
  return apiRequest<ProjectView>('/projects', { method: 'POST', body: input });
}

export function listOwnProjects(query: ListMyProjectsQuery = {}): Promise<ProjectView[]> {
  const search = new URLSearchParams();
  if (query.status) search.set('status', query.status);
  const qs = search.toString();
  return apiRequest<ProjectView[]>(`/projects/me${qs ? `?${qs}` : ''}`, { method: 'GET' });
}

export function getProject(id: string): Promise<ProjectView> {
  return apiRequest<ProjectView>(`/projects/${encodeURIComponent(id)}`, { method: 'GET' });
}

/**
 * ON-SET Phase 9 — one-shot upload URL for this project's cover.
 *
 * Returns no public URL by design: upload to `uploadUrl`, then send `key`
 * back through updateProject({ coverKey }). The server is the only thing
 * that turns a key into a stored link.
 */
export function createProjectCoverUrl(
  id: string,
  input: CreateProjectCoverUrlInput,
): Promise<ProjectCoverUrlView> {
  return apiRequest<ProjectCoverUrlView>(
    `/projects/${encodeURIComponent(id)}/cover-url`,
    { method: 'POST', body: input },
  );
}

export function updateProject(id: string, input: UpdateProjectInput): Promise<ProjectView> {
  return apiRequest<ProjectView>(`/projects/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: input,
  });
}

/**
 * Q2.7 (P-24) — discard a draft for good.
 *
 * The server only allows it while the project is DRAFT or REJECTED: once a
 * call has been published, talent have seen it and may have applied, so the
 * way out is Close, not Delete. Anything else comes back 409
 * PROJECT_NOT_EDITABLE, which the caller should render as "this call is
 * live — close it instead" rather than a generic failure.
 *
 * Resolves with nothing (204).
 */
export function deleteProject(id: string): Promise<void> {
  return apiRequest<void>(`/projects/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

/**
 * Submit a DRAFT project for moderation. Server-side guards: producer must
 * be verified, project must have ≥1 role, status must be DRAFT.
 *
 * Returns the updated ProjectView (status: PENDING_REVIEW). Errors:
 *   - 403 PRODUCER_NOT_VERIFIED   → route producer to verification screen
 *   - 409 PROJECT_INVALID_TRANSITION → already submitted / wrong state
 *   - 409 PROJECT_REQUIRES_ROLE   → no roles attached
 *   - 400 CONSENT_KIND_NOT_ALLOWED / CONSENT_VERSION_UNKNOWN → the tick refused
 *
 * The body carries the PROJECT_LEGITIMATE_CASTING tick (contract B5); it is
 * optional on the server.
 */
export function submitProject(id: string, body: SubmitProjectBody = {}): Promise<ProjectView> {
  return apiRequest<ProjectView>(`/projects/${encodeURIComponent(id)}/submit`, {
    method: 'POST',
    body,
  });
}

/**
 * ON-SET Phase 7 — bring back the roles the apply-deadline sweep closed.
 *
 * A separate call rather than a PATCH because PATCH is DRAFT-only
 * server-side, and extending a deadline is by definition something you do
 * to a live casting call. Errors:
 *   - 409 PROJECT_DEADLINE_PASSED     → the new date is not in the future
 *   - 409 PROJECT_NOTHING_TO_REOPEN   → nothing was closed by the deadline
 *   - 409 PROJECT_INVALID_TRANSITION  → project is not PUBLISHED
 */
export function reopenApplications(
  id: string,
  input: ReopenApplicationsInput,
): Promise<ProjectView> {
  return apiRequest<ProjectView>(
    `/projects/${encodeURIComponent(id)}/reopen-applications`,
    { method: 'POST', body: input },
  );
}

/**
 * ON-SET Phase 9 — finish (wrap) a project.
 *
 * UX B3b: also a DRAFT or REJECTED project that was ever published (an
 * archived one included), and 200 unchanged on one already CLOSED.
 *
 * Close never cancels a booking. If any is ISSUED or ACCEPTED the server
 * refuses with 409 PROJECT_HAS_LIVE_BOOKINGS and names them in the error's
 * `params`; run that through `parseCloseBlockers` to render the list.
 * Other errors:
 *   - 409 PROJECT_INVALID_TRANSITION → never published, or in review
 *   - 404                            → not the caller's project
 */
export function closeProject(id: string): Promise<ProjectView> {
  return apiRequest<ProjectView>(`/projects/${encodeURIComponent(id)}/close`, {
    method: 'POST',
  });
}

/**
 * UX B3b — take a live project back to drafts (`archivedAt` set). It leaves
 * every talent surface; roles keep their state and are editable again, and
 * submitting sends it back to review. Errors (see project-lifecycle.ts):
 *   - 409 PROJECT_HAS_LIVE_BOOKINGS  → params as for close
 *   - 409 PROJECT_INVALID_TRANSITION → not live (an archived draft is 200)
 *   - 404                            → not the caller's project, or an
 *                                      older server without the route
 */
export function archiveProject(id: string): Promise<ProjectView> {
  return apiRequest<ProjectView>(`/projects/${encodeURIComponent(id)}/archive`, {
    method: 'POST',
  });
}

/**
 * ON-SET Phase 9 — every dashboard number for every project the caller owns.
 *
 * One round trip for the whole tab (its Needs you rows). Projects with no
 * roles are ABSENT from the result rather than zero-filled — treat a missing
 * entry as all-zeroes.
 */
export function listOwnProjectStats(): Promise<ProjectStats[]> {
  return apiRequest<ProjectStats[]>('/projects/me/stats', { method: 'GET' });
}

/** The same numbers for one project. 404 when the caller does not own it. */
export function getProjectStats(id: string): Promise<ProjectStats> {
  return apiRequest<ProjectStats>(`/projects/${encodeURIComponent(id)}/stats`, {
    method: 'GET',
  });
}

/**
 * Clear "N new" for a project, or one role on it.
 *
 * Call this when the applicants have actually reached the screen — the
 * server deliberately does not clear the counter on a GET, because only the
 * client knows whether they were seen. Idempotent.
 */
export function markApplicationsSeen(
  id: string,
  input: MarkApplicationsSeenInput = {},
): Promise<MarkApplicationsSeenResult> {
  // The same mark now clears the Projects tab's count too.
  return thenBadgesChanged(
    apiRequest<MarkApplicationsSeenResult>(`/projects/${encodeURIComponent(id)}/applications/seen`, {
      method: 'POST',
      body: input,
    }),
  );
}
