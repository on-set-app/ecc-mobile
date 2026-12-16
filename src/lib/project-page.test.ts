import type { DiscoverRoleView } from '../shared/dto/discovery';

import { projectRolesOf, projectRolesQuery, sharedProjectPay } from './project-page';

function role(id: string, over: Partial<DiscoverRoleView> = {}, projectId = 'p1'): DiscoverRoleView {
  return {
    id,
    createdAt: `2026-12-0${id.length}T00:00:00.000Z`,
    payStatus: 'PAID',
    payAmountEgp: 1000,
    project: { id: projectId } as DiscoverRoleView['project'],
    ...over,
  } as DiscoverRoleView;
}

describe('projectRolesQuery', () => {
  it('trims and keeps a searchable title', () => {
    expect(projectRolesQuery('  Beit El Ezz ')).toBe('Beit El Ezz');
  });
  it('is null below the feed minimum', () => {
    expect(projectRolesQuery('A')).toBeNull();
    expect(projectRolesQuery('   ')).toBeNull();
  });
  it('clamps to the feed maximum', () => {
    expect(projectRolesQuery('x'.repeat(200))).toHaveLength(80);
  });
});

describe('projectRolesOf', () => {
  it('keeps only roles on the same project, once each, oldest first', () => {
    const seed = role('bb', { createdAt: '2026-12-05T00:00:00.000Z' });
    const roles = projectRolesOf(seed, [
      role('a', { createdAt: '2026-12-01T00:00:00.000Z' }),
      role('other', {}, 'p2'),
      { ...seed },
      role('ccc', { createdAt: '2026-12-09T00:00:00.000Z' }),
    ]);
    expect(roles.map((r) => r.id)).toEqual(['a', 'bb', 'ccc']);
  });

  it('always lists the seed role, even with an empty feed', () => {
    const seed = role('only');
    expect(projectRolesOf(seed, [])).toEqual([seed]);
  });
});

describe('sharedProjectPay', () => {
  it('states the pay when every role pays the same', () => {
    expect(sharedProjectPay([role('a'), role('b')])).toEqual({
      kind: 'shared',
      payStatus: 'PAID',
      payAmountEgp: 1000,
    });
  });
  it('says it varies when roles differ', () => {
    expect(sharedProjectPay([role('a'), role('b', { payAmountEgp: 2000 })])).toEqual({
      kind: 'varies',
    });
    expect(sharedProjectPay([role('a'), role('b', { payStatus: 'UNPAID', payAmountEgp: null })]))
      .toEqual({ kind: 'varies' });
  });
  it('says it varies for no roles', () => {
    expect(sharedProjectPay([])).toEqual({ kind: 'varies' });
  });
});
