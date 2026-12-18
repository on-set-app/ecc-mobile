import {
  emptyStats,
  folderCounts,
  hasAnyCount,
  indexStats,
  liveOnRole,
  orderRolesByAttention,
  roleAttentionParts,
  statsByProjectId,
  toCardCounters,
} from './project-stats';
import type { ProjectStats, RoleStats } from '../shared/dto/project';

function makeStats(overrides: Partial<ProjectStats> = {}): ProjectStats {
  return {
    projectId: 'pr1',
    submitted: 0,
    shortlisted: 0,
    booked: 0,
    rejected: 0,
    newCount: 0,
    roles: [],
    ...overrides,
  };
}

function makeRole(overrides: Partial<RoleStats> = {}): RoleStats {
  return {
    roleId: 'r1',
    title: 'بطل أول',
    submitted: 0,
    shortlisted: 0,
    booked: 0,
    rejected: 0,
    newCount: 0,
    ...overrides,
  };
}

describe('statsByProjectId', () => {
  it('finds a project in the index', () => {
    const index = indexStats([makeStats({ projectId: 'pr1', submitted: 4 })]);

    expect(statsByProjectId(index, 'pr1').submitted).toBe(4);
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

describe('toCardCounters', () => {
  it('counts everyone who applied, then how many got shortlisted and booked', () => {
    expect(
      toCardCounters(makeStats({ submitted: 14, shortlisted: 5, booked: 2, rejected: 3, newCount: 3 })),
    ).toEqual({ applied: 24, shortlisted: 5, booked: 2, newCount: 3 });
  });
});

describe('hasAnyCount', () => {
  it('is false for a project nobody has applied to', () => {
    expect(hasAnyCount(toCardCounters(makeStats()))).toBe(false);
  });

  it.each([
    ['applied', { submitted: 1 }],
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

describe('liveOnRole', () => {
  it('counts the applications still waiting on someone', () => {
    expect(liveOnRole(makeRole({ submitted: 4, shortlisted: 2, booked: 1, rejected: 9 }))).toBe(6);
  });

  it('is zero on a role whose applicants have all been dealt with', () => {
    expect(liveOnRole(makeRole({ booked: 1, rejected: 3 }))).toBe(0);
  });
});

describe('folderCounts', () => {
  it('maps the funnel onto the four applicant folders', () => {
    expect(
      folderCounts({ submitted: 4, shortlisted: 2, booked: 1, rejected: 9 }),
    ).toEqual({ to_review: 4, shortlist: 2, booked: 1, no: 9 });
  });

  it('reads a single role as happily as a whole project', () => {
    // The applicant list is role-scoped when opened from a dashboard row,
    // and a segment labelled "Shortlist 12" above a list of 3 is worse than
    // no number at all.
    const role = makeRole({ submitted: 1, shortlisted: 1, booked: 0, rejected: 2 });

    expect(folderCounts(role)).toEqual({ to_review: 1, shortlist: 1, booked: 0, no: 2 });
  });
});

describe('roleAttentionParts', () => {
  const role = (over: Partial<RoleStats> = {}): RoleStats => ({
    roleId: 'r1',
    title: 'Lead',
    submitted: 0,
    shortlisted: 0,
    booked: 0,
    rejected: 0,
    newCount: 0,
    ...over,
  });

  it('leads with unseen applicants when there are any', () => {
    expect(roleAttentionParts(role({ newCount: 3, submitted: 9 }))).toEqual([
      { kind: 'new', count: 3 },
    ]);
  });

  it('drops a zero rather than printing "0 new"', () => {
    expect(roleAttentionParts(role({ newCount: 3, submitted: 3 }))).toEqual([
      { kind: 'new', count: 3 },
    ]);
  });

  it('falls back to live applicants — submitted plus shortlisted', () => {
    expect(roleAttentionParts(role({ submitted: 4, shortlisted: 2 }))).toEqual([
      { kind: 'applied', count: 6 },
    ]);
  });

  it('says "booked" instead of "No applicants" once everyone live is booked (P-06)', () => {
    // The exact contradiction from the report: the CASTING card read
    // "Booked 2" while both role rows read "No applicants".
    expect(roleAttentionParts(role({ booked: 2 }))).toEqual([{ kind: 'booked', count: 2 }]);
  });

  it('prefers live applicants over bookings when both exist', () => {
    // Live ones are the ones still waiting on the producer.
    expect(roleAttentionParts(role({ submitted: 1, booked: 2 }))).toEqual([
      { kind: 'applied', count: 1 },
    ]);
  });

  it('says "No applicants" only when there have genuinely never been any', () => {
    expect(roleAttentionParts(role({ rejected: 5 }))).toEqual([{ kind: 'applied', count: 0 }]);
    expect(roleAttentionParts(role())).toEqual([{ kind: 'applied', count: 0 }]);
  });
});
