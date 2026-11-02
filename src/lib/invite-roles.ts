import type { ProjectStats, ProjectView } from '../shared/dto/project';

// =============================================================================
// Invite roles — which of the producer's roles a talent can be invited to.
// -----------------------------------------------------------------------------
// QA 2026-11-02: the invite sheet offered full roles, gave no sign that a
// talent was already invited, and offered roles written for another gender.
//   - Full (booked >= headcount): left out — there is no seat to apply for.
//   - Invited: shown, marked, not selectable.
//   - Gender mismatch: shown and marked. Gender is advisory (decision in
//     force), so the producer may still invite; they just see it first.
// =============================================================================

export interface InviteRoleOption {
  readonly roleId: string;
  readonly roleTitle: string;
  readonly projectTitle: string;
  readonly invited: boolean;
  readonly genderMismatch: boolean;
}

export function inviteRoleOptions(
  projects: readonly Pick<ProjectView, 'title' | 'roles'>[],
  stats: readonly Pick<ProjectStats, 'roles'>[] | null,
  talentGender: string | null,
  invitedRoleIds: ReadonlySet<string>,
): InviteRoleOption[] {
  const bookedByRole = new Map<string, number>();
  for (const project of stats ?? []) {
    for (const role of project.roles) bookedByRole.set(role.roleId, role.booked);
  }
  return projects.flatMap((project) =>
    project.roles
      .filter((role) => role.closedAt === null)
      .filter((role) => (bookedByRole.get(role.id) ?? 0) < role.headcount)
      .map((role) => ({
        roleId: role.id,
        roleTitle: role.title,
        projectTitle: project.title,
        invited: invitedRoleIds.has(role.id),
        genderMismatch:
          role.gender !== null && talentGender !== null && role.gender !== talentGender,
      })),
  );
}
