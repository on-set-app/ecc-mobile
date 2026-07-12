import type {
  DiscoverRoleView,
  DiscoverRolesQuery,
  DiscoverRolesResult,
} from '../shared/dto/discovery';
import { apiRequest } from './api';

// =============================================================================
// Discovery client SDK (Sprint 5).
// -----------------------------------------------------------------------------
// Talent-only: requires a TALENT access token. The backend gate
// (@Roles('TALENT') on DiscoveryController) enforces this server-side.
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

export function listOpenRoles(
  query: Partial<DiscoverRolesQuery> = {},
): Promise<DiscoverRolesResult> {
  const search = new URLSearchParams();
  if (query.category) search.set('category', query.category);
  if (query.gender) search.set('gender', query.gender);
  if (query.governorate) search.set('governorate', query.governorate);
  if (query.cursor) search.set('cursor', query.cursor);
  search.set('limit', String(query.limit ?? 20));
  return apiRequest<DiscoverRolesResult>(
    `/discover/roles?${search.toString()}`,
    { method: 'GET' },
  );
}
