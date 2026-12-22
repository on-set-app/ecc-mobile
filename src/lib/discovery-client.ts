import type {
  DiscoverRoleView,
  DiscoverRolesQuery,
  DiscoverRolesResult,
  SavedRolesQuery,
} from '../shared/dto/discovery';
import { apiRequest } from './api';
import { talentCategoryFilterValue } from './talent-types';

// =============================================================================
// Discovery client SDK.
// -----------------------------------------------------------------------------
// Talent-only: requires a TALENT access token. The backend gate
// (@Roles('TALENT') on DiscoveryController) enforces this server-side.
//
// ⚠️ Query strings are built field by field from an explicit Partial, never
// derived from the DTO schema. `DiscoverRolesQuery.sort` carries a
// `.default('MATCH')`, and this tree runs zod v4 where `.partial()`
// PRESERVES defaults (backend runs v3, where it does not). Deriving a
// request shape from the schema here would silently inject `sort=MATCH`
// into calls that meant to leave it unset. Same landmine that has bitten
// this codebase twice; the manual builder below is the fix.
// =============================================================================

/**
 * Read a single open role by id. Returns 404 if the role has been closed
 * or its parent project isn't PUBLISHED.
 */
export function getOpenRole(id: string): Promise<DiscoverRoleView> {
  return apiRequest<DiscoverRoleView>(
    `/discover/roles/${encodeURIComponent(id)}`,
    { method: 'GET' },
  );
}

function buildQuery(query: Partial<DiscoverRolesQuery>): string {
  const search = new URLSearchParams();
  // The shown category (the design's 5): Model goes as MODEL, which the
  // server matches against every modeling type (§1.2).
  // Search plan seam: both may be a list (repeated keys) once the server
  // takes several (RoleSearchCaps).
  const categories = query.category === undefined ? [] : typeof query.category === 'string' ? [query.category] : query.category;
  for (const category of categories) search.append('category', talentCategoryFilterValue(category));
  if (query.gender) search.set('gender', query.gender);
  const governorates =
    query.governorate === undefined ? [] : typeof query.governorate === 'string' ? [query.governorate] : query.governorate;
  for (const governorate of governorates) search.append('governorate', governorate);
  if (query.q) search.set('q', query.q);
  if (query.payStatus) search.set('payStatus', query.payStatus);
  if (query.projectType) search.set('projectType', query.projectType);
  // Round 4 set 3 (§3.5); the caller sends at most one of the three, and
  // these only to a server with the project-type list.
  if (query.projectTypeKey) search.set('projectTypeKey', query.projectTypeKey);
  if (query.projectTypeGroup) search.set('projectTypeGroup', query.projectTypeGroup);
  if (query.sort) search.set('sort', query.sort);
  if (query.fitsMe) search.set('fitsMe', 'true');
  if (query.projectId) search.set('projectId', query.projectId);
  if (query.cursor) search.set('cursor', query.cursor);
  search.set('limit', String(query.limit ?? 20));
  return search.toString();
}

export function listOpenRoles(
  query: Partial<DiscoverRolesQuery> = {},
): Promise<DiscoverRolesResult> {
  return apiRequest<DiscoverRolesResult>(
    `/discover/roles?${buildQuery(query)}`,
    { method: 'GET' },
  );
}

/**
 * ON-SET Phase 7 — the talent's saved casting calls, newest save first.
 *
 * Unlike the feed this includes roles that have since closed, each carrying
 * a non-null `closedAt`. Render those as closed rather than filtering them
 * out: a saved item that disappears without explanation reads as a bug.
 */
export function listSavedRoles(
  query: Partial<SavedRolesQuery> = {},
): Promise<DiscoverRolesResult> {
  return apiRequest<DiscoverRolesResult>(
    `/discover/saved?${buildQuery(query)}`,
    { method: 'GET' },
  );
}

/**
 * Save a role to drafts. Idempotent server-side — a double tap is not an
 * error. 404 if the role is no longer open.
 */
export function saveRole(id: string): Promise<void> {
  return apiRequest<void>(`/discover/roles/${encodeURIComponent(id)}/save`, {
    method: 'POST',
  });
}

/** Remove a role from drafts. Idempotent, and works on closed roles. */
export function unsaveRole(id: string): Promise<void> {
  return apiRequest<void>(`/discover/roles/${encodeURIComponent(id)}/save`, {
    method: 'DELETE',
  });
}
