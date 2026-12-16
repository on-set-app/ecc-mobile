import type { DiscoverRoleView } from '../shared/dto/discovery';

import {
  loadProjectRoles,
  loadProjectRolesByTitle,
  projectRolesOf,
  projectRolesQuery,
  sharedProjectPay,
} from './project-page';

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

describe('loadProjectRoles', () => {
  const seed = role('s', { createdAt: '2026-12-05T00:00:00.000Z' });
  seed.project = { id: 'p1', title: 'Beit El Ezz', type: 'TV' } as DiscoverRoleView['project'];
  const page = (items: DiscoverRoleView[], nextCursor: string | null) => ({
    items,
    nextCursor,
    truncated: false,
    total: null,
  });

  describe('project filter (new server)', () => {
    it('asks for the project, and is whole when the server answers', async () => {
      const fetchFeed = jest.fn().mockResolvedValue(page([role('a'), { ...seed }, role('b')], null));
      const result = await loadProjectRoles(seed, fetchFeed);
      expect(fetchFeed).toHaveBeenCalledTimes(1);
      expect(fetchFeed).toHaveBeenCalledWith({ projectId: 'p1', limit: 50, cursor: undefined });
      expect(result.roles.map((r) => r.id).sort()).toEqual(['a', 'b', 's']);
      expect(result.exhaustive).toBe(true);
    });

    it('always lists the seed, even when the server leaves it out', async () => {
      const fetchFeed = jest.fn().mockResolvedValue(page([role('a')], null));
      const result = await loadProjectRoles(seed, fetchFeed);
      expect(result.roles.map((r) => r.id).sort()).toEqual(['a', 's']);
      expect(result.exhaustive).toBe(true);
    });

    it('follows the cursor', async () => {
      const fetchFeed = jest
        .fn()
        .mockResolvedValueOnce(page([role('a')], 'c1'))
        .mockResolvedValueOnce(page([role('b')], null));
      const result = await loadProjectRoles(seed, fetchFeed);
      expect(fetchFeed).toHaveBeenNthCalledWith(2, { projectId: 'p1', limit: 50, cursor: 'c1' });
      expect(result.roles.map((r) => r.id).sort()).toEqual(['a', 'b', 's']);
      expect(result.exhaustive).toBe(true);
    });

    it('reads three pages at most, and then claims no count', async () => {
      let n = 0;
      const fetchFeed = jest.fn().mockImplementation(async () => page([role(`r${n++}`)], 'more'));
      const result = await loadProjectRoles(seed, fetchFeed);
      expect(fetchFeed).toHaveBeenCalledTimes(3);
      expect(result.roles).toHaveLength(4);
      expect(result.exhaustive).toBe(false);
    });

    it('lists the seed alone, without a count, for a closed or hidden project', async () => {
      const fetchFeed = jest.fn().mockResolvedValue(page([], null));
      await expect(loadProjectRoles(seed, fetchFeed)).resolves.toEqual({
        roles: [seed],
        exhaustive: false,
      });
      expect(fetchFeed).toHaveBeenCalledTimes(1);
    });

    it('passes a feed failure through', async () => {
      await expect(
        loadProjectRoles(seed, jest.fn().mockRejectedValue(new Error('down'))),
      ).rejects.toThrow('down');
    });
  });

  describe('old server (filter ignored, general feed back)', () => {
    const general = page([role('a'), role('x', {}, 'p2')], 'g1');

    it('spots other projects and falls back to the title search', async () => {
      const fetchFeed = jest
        .fn()
        .mockResolvedValueOnce(general)
        .mockResolvedValueOnce(page([role('a'), role('b'), role('y', {}, 'p2')], null));
      const result = await loadProjectRoles(seed, fetchFeed);
      expect(fetchFeed).toHaveBeenCalledTimes(2);
      expect(fetchFeed).toHaveBeenNthCalledWith(
        2,
        expect.objectContaining({ q: 'Beit El Ezz', projectType: 'TV', sort: 'NEWEST', limit: 50 }),
      );
      expect(fetchFeed.mock.calls[1][0]).not.toHaveProperty('projectId');
      expect(result.roles.map((r) => r.id).sort()).toEqual(['a', 'b', 's']);
      expect(result.exhaustive).toBe(true);
    });

    it('spots other projects on the last page too', async () => {
      const fetchFeed = jest
        .fn()
        .mockResolvedValueOnce(page([role('x', {}, 'p2')], null))
        .mockResolvedValueOnce(page([role('a')], null));
      const result = await loadProjectRoles(seed, fetchFeed);
      expect(fetchFeed).toHaveBeenCalledTimes(2);
      expect(result.roles.map((r) => r.id).sort()).toEqual(['a', 's']);
    });

    it('lists the seed alone when the title cannot be searched', async () => {
      const short = { ...seed, project: { ...seed.project, title: 'A' } };
      const fetchFeed = jest.fn().mockResolvedValueOnce(general);
      await expect(loadProjectRoles(short, fetchFeed)).resolves.toEqual({
        roles: [short],
        exhaustive: false,
      });
      expect(fetchFeed).toHaveBeenCalledTimes(1);
    });
  });
});

describe('loadProjectRolesByTitle', () => {
  const seed = role('s', { createdAt: '2026-12-05T00:00:00.000Z' });
  seed.project = { id: 'p1', title: 'Beit El Ezz', type: 'TV' } as DiscoverRoleView['project'];
  const page = (items: DiscoverRoleView[], nextCursor: string | null) => ({
    items,
    nextCursor,
    truncated: false,
    total: null,
  });

  it('asks the feed newest first, by title and type, and is whole at the last page', async () => {
    const fetchFeed = jest.fn().mockResolvedValue(page([role('a'), role('x', {}, 'p2')], null));
    const result = await loadProjectRolesByTitle(seed, fetchFeed);
    expect(fetchFeed).toHaveBeenCalledWith(
      expect.objectContaining({ q: 'Beit El Ezz', projectType: 'TV', sort: 'NEWEST', limit: 50 }),
    );
    expect(result.roles.map((r) => r.id).sort()).toEqual(['a', 's']);
    expect(result.exhaustive).toBe(true);
  });

  it('stops on the first page past the project block', async () => {
    const fetchFeed = jest
      .fn()
      .mockResolvedValueOnce(page([role('x', {}, 'p2')], '1'))
      .mockResolvedValueOnce(page([role('a')], '2'))
      .mockResolvedValueOnce(page([role('y', {}, 'p2')], '3'));
    const result = await loadProjectRolesByTitle(seed, fetchFeed);
    expect(fetchFeed).toHaveBeenCalledTimes(3);
    expect(result.exhaustive).toBe(true);
  });

  it('is not exhaustive when the page cap is hit mid-block', async () => {
    const fetchFeed = jest.fn().mockResolvedValue(page([role('a')], 'more'));
    const result = await loadProjectRolesByTitle(seed, fetchFeed);
    expect(fetchFeed).toHaveBeenCalledTimes(3);
    expect(result.exhaustive).toBe(false);
  });

  it('does not search a title that is too short', async () => {
    const short = { ...seed, project: { ...seed.project, title: 'A' } };
    const fetchFeed = jest.fn();
    await expect(loadProjectRolesByTitle(short, fetchFeed)).resolves.toEqual({
      roles: [short],
      exhaustive: false,
    });
    expect(fetchFeed).not.toHaveBeenCalled();
  });
});
