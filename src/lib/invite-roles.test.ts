import type { ProjectStats, ProjectView } from '../shared/dto/project';

import { inviteRoleOptions } from './invite-roles';

const role = (id: string, over: Record<string, unknown> = {}) => ({
  id,
  title: `Role ${id}`,
  headcount: 1,
  gender: 'MALE',
  closedAt: null,
  ...over,
});

const projects = [
  { title: 'Film', roles: [role('a'), role('b'), role('c', { gender: 'FEMALE' })] },
] as unknown as ProjectView[];

const stats = [
  { roles: [{ roleId: 'a', booked: 1 }, { roleId: 'b', booked: 0 }] },
] as unknown as ProjectStats[];

describe('inviteRoleOptions', () => {
  it('leaves out full roles and closed roles', () => {
    const closed = [
      { title: 'Film', roles: [role('x', { closedAt: '2026-10-01T00:00:00.000Z' })] },
    ] as unknown as ProjectView[];
    expect(inviteRoleOptions(projects, stats, null, new Set()).map((o) => o.roleId)).toEqual([
      'b',
      'c',
    ]);
    expect(inviteRoleOptions(closed, null, null, new Set())).toEqual([]);
  });

  it('marks roles the talent is already invited to', () => {
    const options = inviteRoleOptions(projects, stats, null, new Set(['b']));
    expect(options.find((o) => o.roleId === 'b')?.invited).toBe(true);
    expect(options.find((o) => o.roleId === 'c')?.invited).toBe(false);
  });

  it('marks a gender mismatch only when the talent gender is known', () => {
    expect(
      inviteRoleOptions(projects, stats, 'MALE', new Set()).find((o) => o.roleId === 'c')
        ?.genderMismatch,
    ).toBe(true);
    expect(
      inviteRoleOptions(projects, stats, null, new Set()).find((o) => o.roleId === 'c')
        ?.genderMismatch,
    ).toBe(false);
  });
});
