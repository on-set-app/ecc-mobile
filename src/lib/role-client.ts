import type { AddRoleInput, RoleView, UpdateRoleInput } from '../shared/dto/project';
import { apiRequest } from './api';

// Role CRUD SDK. Mirrors backend
//   POST   /v1/projects/:projectId/roles
//   PATCH  /v1/roles/:id
//   DELETE /v1/roles/:id
// Same shape as project-client.ts: one named export per endpoint, typed
// against the shared DTO mirror, errors bubble as ApiError. apiRequest
// already handles 204 No Content (returns undefined).

export function addRole(projectId: string, input: AddRoleInput): Promise<RoleView> {
  return apiRequest<RoleView>(
    `/projects/${encodeURIComponent(projectId)}/roles`,
    { method: 'POST', body: input },
  );
}

export function updateRole(roleId: string, input: UpdateRoleInput): Promise<RoleView> {
  return apiRequest<RoleView>(
    `/roles/${encodeURIComponent(roleId)}`,
    { method: 'PATCH', body: input },
  );
}

export function deleteRole(roleId: string): Promise<void> {
  return apiRequest<void>(
    `/roles/${encodeURIComponent(roleId)}`,
    { method: 'DELETE' },
  );
}

/**
 * Stop a role taking applications without deleting its history.
 * Needs backend `POST /v1/roles/:id/close` (QA 2026-11-02; not yet built —
 * see the mobile-producer report).
 */
export function closeRole(roleId: string): Promise<RoleView> {
  return apiRequest<RoleView>(
    `/roles/${encodeURIComponent(roleId)}/close`,
    { method: 'POST' },
  );
}
