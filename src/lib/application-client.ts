import type {
  ApplicationListResult,
  ApplicationView,
  CreateApplicationInput,
  ListProjectApplicationsQuery,
} from '../shared/dto/application';
import { apiRequest } from './api';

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
  );
}

export function getApplication(id: string): Promise<ApplicationView> {
  return apiRequest<ApplicationView>(
    `/applications/${encodeURIComponent(id)}`,
    { method: 'GET' },
  );
}

export function shortlistApplication(id: string): Promise<ApplicationView> {
  return apiRequest<ApplicationView>(
    `/applications/${encodeURIComponent(id)}/shortlist`,
    { method: 'POST' },
  );
}

export function rejectApplication(id: string): Promise<ApplicationView> {
  return apiRequest<ApplicationView>(
    `/applications/${encodeURIComponent(id)}/reject`,
    { method: 'POST' },
  );
}
