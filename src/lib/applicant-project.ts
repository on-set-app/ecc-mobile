import type { ProjectView, RoleView } from '../shared/dto/project';

import { findRoleInProjects } from './applicant-role-context';
import { getProject, listOwnProjects } from './project-client';

/**
 * Which project and role an applicant's role belongs to, read from the
 * server. `projectIdHint` (the board the producer came from) is tried
 * first; a stale hint falls back to every project the caller can open.
 * Null when no project holds the role; a failed read throws.
 */
export async function readApplicantProject(
  roleId: string,
  projectIdHint: string | null,
): Promise<{ project: ProjectView; role: RoleView } | null> {
  if (projectIdHint) {
    const found = findRoleInProjects([await getProject(projectIdHint)], roleId);
    if (found) return found;
  }
  return findRoleInProjects(await listOwnProjects(), roleId);
}
