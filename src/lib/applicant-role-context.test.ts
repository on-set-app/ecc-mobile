import type { ProjectView } from '../shared/dto/project';

import {
  applicantRoleHint,
  findRoleInProjects,
  projectAcceptsCastingActions,
} from './applicant-role-context';

// isArchivedDraft comes from ./project-lifecycle, whose permission helpers
// reach ./api (and expo-constants) at import time. Nothing here needs it.
jest.mock('./api', () => ({ ApiError: class ApiError extends Error {} }));

const role = { title: 'Lead', gender: 'MALE', ageMin: 25, ageMax: 35 } as const;

describe('applicantRoleHint', () => {
  it('reports an age inside the range', () => {
    const hint = applicantRoleHint({ gender: 'MALE', ageYears: 30 }, role);
    expect(hint).toMatchObject({ roleTitle: 'Lead', ageFit: 'in', genderMismatch: false });
  });

  it('reports below and above the range', () => {
    expect(applicantRoleHint({ gender: 'MALE', ageYears: 20 }, role).ageFit).toBe('below');
    expect(applicantRoleHint({ gender: 'MALE', ageYears: 40 }, role).ageFit).toBe('above');
  });

  it('is unknown when the role has no range or the age is unknown', () => {
    expect(
      applicantRoleHint({ gender: null, ageYears: 30 }, { ...role, ageMin: null, ageMax: null })
        .ageFit,
    ).toBe('unknown');
    expect(applicantRoleHint({ gender: null, ageYears: null }, role).ageFit).toBe('unknown');
  });

  it('flags a gender mismatch only when both sides stated one', () => {
    expect(applicantRoleHint({ gender: 'FEMALE', ageYears: 30 }, role).genderMismatch).toBe(true);
    expect(applicantRoleHint({ gender: null, ageYears: 30 }, role).genderMismatch).toBe(false);
  });
});

describe('findRoleInProjects', () => {
  it('finds the project that owns the role', () => {
    const projects = [
      { id: 'p1', roles: [{ id: 'r1' }] },
      { id: 'p2', roles: [{ id: 'r2' }] },
    ] as unknown as ProjectView[];
    expect(findRoleInProjects(projects, 'r2')?.project.id).toBe('p2');
    expect(findRoleInProjects(projects, 'nope')).toBeNull();
  });
});

describe('projectAcceptsCastingActions', () => {
  it('refuses on a CLOSED project and allows otherwise', () => {
    expect(projectAcceptsCastingActions({ status: 'CLOSED' })).toBe(false);
    expect(projectAcceptsCastingActions({ status: 'PUBLISHED' })).toBe(true);
    expect(projectAcceptsCastingActions(null)).toBe(true);
  });

  it('waits on an archived draft', () => {
    expect(projectAcceptsCastingActions({ status: 'DRAFT', archivedAt: '2026-12-20T10:00:00.000Z' })).toBe(false);
    expect(projectAcceptsCastingActions({ status: 'DRAFT', archivedAt: null })).toBe(true);
  });
});
