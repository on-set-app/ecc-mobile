import {
  emptyStats,
  hasAnyCount,
  indexStats,
  orderRolesByAttention,
  statsByProjectId,
  toCardCounters,
} from './project-stats';
import type { ProjectStats, RoleStats } from '../shared/dto/project';

function makeStats(overrides: Partial<ProjectStats> = {}): ProjectStats {
  return {
    projectId: 'pr1',
    applied: 0,
    shortlisted: 0,
    booked: 0,
    newCount: 0,
    roles: [],
    ...overrides,
  };
}

function makeRole(overrides: Partial<RoleStats> = {}): RoleStats {
  return { roleId: 'r1', title: 'بطل أول', applied: 0, newCount: 0, withTape: 0, ...overrides };
}

describe('statsByProjectId', () => {
  it('finds a project in the index', () => {
    const index = indexStats([makeStats({ projectId: 'pr1', applied: 4 })]);

    expect(statsByProjectId(index, 'pr1').applied).toBe(4);
  });

  it('returns zeroes for a project the server omitted', () => {
    // A project with no roles produces no aggregate row. Zeroes are the
    // truth; a dash would read as "we could not find out".
    const index = indexStats([makeStats({ projectId: 'other' })]);

    expect(statsByProjectId(index, 'pr1')).toEqual(emptyStats('pr1'));
  });

  it('returns zeroes while the request is still in flight', () => {
    expect(statsByProjectId(null, 'pr1')).toEqual(emptyStats('pr1'));
  });
});

describe('hasAnyCount', () => {
  it('is false for a project nobody has applied to', () => {
    expect(hasAnyCount(toCardCounters(makeStats()))).toBe(false);
  });

  it.each([
    ['applied', { applied: 1 }],
    ['shortlisted', { shortlisted: 1 }],
    ['booked', { booked: 1 }],
    ['newCount', { newCount: 1 }],
  ])('is true when only %s is non-zero', (_label, patch) => {
    expect(hasAnyCount(toCardCounters(makeStats(patch)))).toBe(true);
  });
});

describe('orderRolesByAttention', () => {
  it('puts roles with unseen applicants first, most-unseen first', () => {
    const ordered = orderRolesByAttention([
      makeRole({ roleId: 'quiet', newCount: 0 }),
      makeRole({ roleId: 'busy', newCount: 5 }),
      makeRole({ roleId: 'some', newCount: 2 }),
    ]);

    expect(ordered.map((r) => r.roleId)).toEqual(['busy', 'some', 'quiet']);
  });

  it('keeps the server order among roles with nothing new', () => {
    // Creation order is how the producer built the project; reshuffling it
    // for no reason makes the list feel unstable between refreshes.
    const ordered = orderRolesByAttention([
      makeRole({ roleId: 'first' }),
      makeRole({ roleId: 'second' }),
      makeRole({ roleId: 'third' }),
    ]);

    expect(ordered.map((r) => r.roleId)).toEqual(['first', 'second', 'third']);
  });

  it('is stable for roles tied on newCount', () => {
    const ordered = orderRolesByAttention([
      makeRole({ roleId: 'a', newCount: 3 }),
      makeRole({ roleId: 'b', newCount: 3 }),
    ]);

    expect(ordered.map((r) => r.roleId)).toEqual(['a', 'b']);
  });

  it('does not mutate its input', () => {
    const roles = [makeRole({ roleId: 'quiet' }), makeRole({ roleId: 'busy', newCount: 1 })];
    orderRolesByAttention(roles);

    expect(roles.map((r) => r.roleId)).toEqual(['quiet', 'busy']);
  });

  it('handles a project with no roles', () => {
    expect(orderRolesByAttention([])).toEqual([]);
  });
});
