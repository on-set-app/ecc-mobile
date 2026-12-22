import type { ProjectView, RoleView } from '../shared/dto/project';
import { ProjectStatuses } from '../shared/enums';

import { isArchivedDraft } from './project-lifecycle';
import { roleFitMismatches } from './role-fit';

// =============================================================================
// Applicant role context — which role an applicant applied to, and how they
// sit against it.
// -----------------------------------------------------------------------------
// The producer's application payload carries the talent preview but not the
// role (that embed is the talent's). A row in a project-wide list read as
// "Ahmed · 24 · Cairo" with no hint of which of five roles he was after, or
// whether 24 was inside the 30–40 the role asked for. The project read the
// list screen already has holds both, so these helpers stitch them together.
// =============================================================================

export type AgeFit = 'in' | 'below' | 'above' | 'unknown';

export interface ApplicantRoleHint {
  readonly roleTitle: string;
  readonly ageMin: number | null;
  readonly ageMax: number | null;
  readonly ageFit: AgeFit;
  readonly genderMismatch: boolean;
}

export function applicantRoleHint(
  talent: { gender: string | null; ageYears: number | null },
  role: Pick<RoleView, 'title' | 'gender' | 'ageMin' | 'ageMax'>,
): ApplicantRoleHint {
  const mismatches = roleFitMismatches(
    { gender: talent.gender, age: talent.ageYears },
    { gender: role.gender, ageMin: role.ageMin, ageMax: role.ageMax },
  );
  const hasRange = role.ageMin !== null || role.ageMax !== null;
  let ageFit: AgeFit = 'unknown';
  if (hasRange && talent.ageYears !== null) {
    if (mismatches.some((m) => m.kind === 'ageBelow')) ageFit = 'below';
    else if (mismatches.some((m) => m.kind === 'ageAbove')) ageFit = 'above';
    else ageFit = 'in';
  }
  return {
    roleTitle: role.title,
    ageMin: role.ageMin,
    ageMax: role.ageMax,
    ageFit,
    genderMismatch: mismatches.some((m) => m.kind === 'gender'),
  };
}

/** Locate a role among the producer's projects (a push lands with no project id). */
export function findRoleInProjects(
  projects: readonly ProjectView[],
  roleId: string,
): { project: ProjectView; role: RoleView } | null {
  for (const project of projects) {
    const role = project.roles.find((r) => r.id === roleId);
    if (role) return { project, role };
  }
  return null;
}

/**
 * Whether the producer may still move applicants forward (shortlist). A CLOSED call has finished casting; the server refuses these too,
 * so offering the buttons only produced an error toast — and a shortlist
 * opened a thread with a talent on a call that had already wrapped. An
 * archived draft is off every talent surface: shortlisting and new offers
 * wait until it is live again (UX B3b).
 */
export function projectAcceptsCastingActions(
  project: (Pick<ProjectView, 'status'> & { readonly archivedAt?: string | null }) | null,
): boolean {
  if (!project) return true;
  return project.status !== ProjectStatuses.CLOSED && !isArchivedDraft(project);
}
