import { readApplicantProject } from './applicant-project';
import { getProject, listOwnProjects } from './project-client';

jest.mock('./project-client', () => ({ getProject: jest.fn(), listOwnProjects: jest.fn() }));

// isArchivedDraft comes from ./project-lifecycle, whose permission helpers
// reach ./api (and expo-constants) at import time. Nothing here needs it.
jest.mock('./api', () => ({ ApiError: class ApiError extends Error {} }));

const role = { id: 'r1', title: 'Lead' };
const project = (id: string, roles: { id: string; title: string }[]) => ({ id, roles }) as never;

describe('readApplicantProject', () => {
  beforeEach(() => jest.resetAllMocks());

  it('reads the hinted project first', async () => {
    jest.mocked(getProject).mockResolvedValue(project('p1', [role]));
    const found = await readApplicantProject('r1', 'p1');
    expect(found?.role.id).toBe('r1');
    expect(listOwnProjects).not.toHaveBeenCalled();
  });

  it('falls back to every project when the hint is stale', async () => {
    jest.mocked(getProject).mockResolvedValue(project('p1', []));
    jest.mocked(listOwnProjects).mockResolvedValue([project('p2', [role])]);
    expect((await readApplicantProject('r1', 'p1'))?.project).toEqual(project('p2', [role]));
  });

  it('is null when no project holds the role, and throws when a read fails', async () => {
    jest.mocked(listOwnProjects).mockResolvedValue([]);
    expect(await readApplicantProject('r1', null)).toBeNull();
    jest.mocked(listOwnProjects).mockRejectedValue(new Error('offline'));
    await expect(readApplicantProject('r1', null)).rejects.toThrow('offline');
  });
});
