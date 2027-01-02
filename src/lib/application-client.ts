import type {
  ApplicationListResult,
  ApplicationView,
  BulkRejectApplicationsResult,
  CreateApplicationInput,
  ListProjectApplicationsQuery,
} from '../shared/dto/application';
import { apiRequest } from './api';
import { nameDeletedApplicant } from './deleted-account';
import i18n from '../i18n';
import { rejectApplicationsInBulk, type BulkRejectSummary } from './bulk-reject';

// =============================================================================
// Application client SDK (Sprint 4).
// -----------------------------------------------------------------------------
// Talent + producer surfaces are split by role; both share the
// /v1/applications base path and authenticate via the existing access token.
// Errors map to ApiError.code:
//   APPLICATION_EXISTS         (409) — already applied to this role
//   APPLICATION_NOT_ALLOWED    (403) — role closed / project not published
//                                       / talent profile hidden / media not owned
//   PROJECT_NOT_FOUND / 404    — wrong project (or producer doesn't own it)
// =============================================================================

// ----- Talent surface --------------------------------------------------------

export function applyToRole(
  roleId: string,
  input: CreateApplicationInput,
): Promise<ApplicationView> {
  return apiRequest<ApplicationView>(
    `/roles/${encodeURIComponent(roleId)}/applications`,
    {
      method: 'POST',
      body: input,
    },
  );
}

export function listOwnApplications(
  query: { cursor?: string; limit?: number } = {},
): Promise<ApplicationListResult> {
  const search = new URLSearchParams();
  if (query.cursor) search.set('cursor', query.cursor);
  if (query.limit !== undefined) search.set('limit', String(query.limit));
  const qs = search.toString();
  return apiRequest<ApplicationListResult>(
    `/applications/me${qs ? `?${qs}` : ''}`,
    { method: 'GET' },
  );
}

export function withdrawApplication(id: string): Promise<ApplicationView> {
  return apiRequest<ApplicationView>(
    `/applications/${encodeURIComponent(id)}/withdraw`,
    { method: 'POST' },
  );
}

// ----- Producer surface ------------------------------------------------------

export function listProjectApplications(
  projectId: string,
  query: ListProjectApplicationsQuery = { limit: 20, sort: 'TRUST' },
): Promise<ApplicationListResult> {
  // Built field by field rather than from an object: the backend is on zod
  // v3 and this tree on v4, where `.partial()` keeps `.default()`. Serialising
  // a parsed query wholesale has bitten three times now.
  const search = new URLSearchParams();
  if (query.folder) search.set('folder', query.folder);
  // ON-SET Phase 9 — narrow to one role, from a dashboard row.
  if (query.roleId) search.set('roleId', query.roleId);
  if (query.cursor) search.set('cursor', query.cursor);
  // ON-SET Phase 6: always sent explicitly rather than relying on the
  // server default, so the toggle a producer sees and the order they get
  // cannot drift apart.
  search.set('sort', query.sort);
  search.set('limit', String(query.limit));
  return apiRequest<ApplicationListResult>(
    `/projects/${encodeURIComponent(projectId)}/applications?${search.toString()}`,
    { method: 'GET' },
  ).then((page) => ({ ...page, items: page.items.map(namedApplicant) }));
}

/** "Deleted account" as the name of an applicant who deleted their account (deleted-account.ts). */
function namedApplicant(app: ApplicationView): ApplicationView {
  return nameDeletedApplicant(app, i18n.t('applications.deletedAccount'));
}

export function getApplication(id: string): Promise<ApplicationView> {
  return apiRequest<ApplicationView>(
    `/applications/${encodeURIComponent(id)}`,
    { method: 'GET' },
  ).then(namedApplicant);
}

export function shortlistApplication(id: string): Promise<ApplicationView> {
  return apiRequest<ApplicationView>(
    `/applications/${encodeURIComponent(id)}/shortlist`,
    { method: 'POST' },
  ).then(namedApplicant);
}

export function rejectApplication(id: string): Promise<ApplicationView> {
  return apiRequest<ApplicationView>(
    `/applications/${encodeURIComponent(id)}/reject`,
    { method: 'POST' },
  ).then(namedApplicant);
}

/**
 * ON-SET 2 (R-17) — bulk "Not this time": `POST /applications/reject`.
 * 404 NOT_FOUND (nothing written) when any id is not this producer's.
 */
function rejectApplicationsBulkRequest(
  applicationIds: readonly string[],
): Promise<BulkRejectApplicationsResult> {
  return apiRequest<BulkRejectApplicationsResult>('/applications/reject', {
    method: 'POST',
    body: { applicationIds },
  });
}

/**
 * Reject several applications, falling back to one call per id on a server
 * that predates the bulk route. See src/lib/bulk-reject.ts.
 */
export function rejectApplications(ids: readonly string[]): Promise<BulkRejectSummary> {
  return rejectApplicationsInBulk(ids, {
    rejectBulk: rejectApplicationsBulkRequest,
    rejectOne: rejectApplication,
  });
}

/**
 * ON-SET Phase 9 — take an applicant back off the shortlist.
 *
 * SHORTLISTED → SUBMITTED, and the server deliberately notifies nobody: this
 * is a correction tool for a mis-tapped row, and a talent already told they
 * were shortlisted is better served by silence than by a retraction. A
 * producer who has genuinely changed their mind rejects instead.
 *
 * 409 APPLICATION_NOT_ALLOWED when the application is not SHORTLISTED.
 */
export function unshortlistApplication(id: string): Promise<ApplicationView> {
  return apiRequest<ApplicationView>(
    `/applications/${encodeURIComponent(id)}/unshortlist`,
    { method: 'POST' },
  ).then(namedApplicant);
}
