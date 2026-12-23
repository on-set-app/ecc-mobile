import type { DiscoverRoleView } from '../shared/dto/discovery';
import {
  appendPage,
  buildSavedEntries,
  isInactiveSavedRole,
  withIds,
  withoutIds,
  withoutRoles,
  type SavedEntry,
} from './saved-roles';

const NOW = new Date('2026-11-10T12:00:00Z');

function role(
  id: string,
  over: { closedAt?: string | null; shootEnd?: string | null; applyDeadline?: string | null } = {},
): DiscoverRoleView {
  return {
    id,
    title: `Role ${id}`,
    closedAt: over.closedAt ?? null,
    project: { shootEnd: over.shootEnd ?? null, applyDeadline: over.applyDeadline ?? null },
  } as unknown as DiscoverRoleView;
}

const kinds = (entries: SavedEntry[]) =>
  entries.map((e) =>
    e.kind === 'role' ? e.role.id : e.kind === 'undo' ? `undo:${e.removal.key}` : 'closed',
  );

describe('isInactiveSavedRole', () => {
  it('treats a role the producer closed as inactive', () => {
    expect(isInactiveSavedRole(role('a', { closedAt: '2026-11-01T00:00:00Z' }), NOW)).toBe(true);
  });

  it('treats a role whose shoot already ran as inactive', () => {
    expect(isInactiveSavedRole(role('a', { shootEnd: '2026-11-01T00:00:00Z' }), NOW)).toBe(true);
  });

  // NOW is 14:00 on 10 November in Cairo. A deadline is stored at midnight
  // UTC of its day, and the server keeps it open to the end of that Cairo day.
  it('treats a role whose apply-by day has passed as inactive', () => {
    expect(isInactiveSavedRole(role('a', { applyDeadline: '2026-11-09T00:00:00Z' }), NOW)).toBe(true);
  });

  it('keeps a role open through its apply-by day, by Cairo days', () => {
    expect(isInactiveSavedRole(role('a', { applyDeadline: '2026-11-10T00:00:00Z' }), NOW)).toBe(false);
    expect(isInactiveSavedRole(role('a', { applyDeadline: '2026-11-20T00:00:00Z' }), NOW)).toBe(false);
    // 23:30 on the 10th in Cairo is still the deadline day; 00:30 on the 11th is not.
    const lateOnTheDay = new Date('2026-11-10T21:30:00Z');
    const nextDay = new Date('2026-11-10T22:30:00Z');
    expect(isInactiveSavedRole(role('a', { applyDeadline: '2026-11-10T00:00:00Z' }), lateOnTheDay)).toBe(false);
    expect(isInactiveSavedRole(role('a', { applyDeadline: '2026-11-10T00:00:00Z' }), nextDay)).toBe(true);
  });

  it('keeps an open role with a future shoot active', () => {
    expect(isInactiveSavedRole(role('a', { shootEnd: '2026-12-01T00:00:00Z' }), NOW)).toBe(false);
  });
});

describe('buildSavedEntries', () => {
  const open1 = role('o1');
  const open2 = role('o2');
  const closed1 = role('c1', { closedAt: '2026-11-01T00:00:00Z' });
  const closed2 = role('c2', { shootEnd: '2026-10-01T00:00:00Z' });

  it('lists active roles first, then a closed header and the closed roles', () => {
    const entries = buildSavedEntries([closed1, open1, closed2, open2], [], undefined, NOW);
    expect(kinds(entries)).toEqual(['o1', 'o2', 'closed', 'c1', 'c2']);
  });

  it('groups a role whose apply-by date passed with the closed ones', () => {
    const lapsed = role('d1', { applyDeadline: '2026-11-01T00:00:00Z' });
    const entries = buildSavedEntries([lapsed, open1], [], undefined, NOW);
    expect(kinds(entries)).toEqual(['o1', 'closed', 'd1']);
  });

  it('labels closed roles instead of hiding them, and offers to remove them all', () => {
    const entries = buildSavedEntries([open1, closed1, closed2], [], undefined, NOW);
    const header = entries.find((e) => e.kind === 'closedHeader');
    expect(header).toEqual({ kind: 'closedHeader', removableIds: ['c1', 'c2'] });
  });

  it('has no closed header when nothing is closed', () => {
    expect(kinds(buildSavedEntries([open1, open2], [], undefined, NOW))).toEqual(['o1', 'o2']);
  });

  it('replaces a pending single removal with one undo entry in place, carrying its title', () => {
    const entries = buildSavedEntries([open1, open2], [{ key: 'k', ids: ['o1'] }], undefined, NOW);
    expect(kinds(entries)).toEqual(['undo:k', 'o2']);
    expect(entries[0]).toMatchObject({ kind: 'undo', title: 'Role o1' });
  });

  it('shows a multi-role removal once, without a title', () => {
    const entries = buildSavedEntries(
      [open1, closed1, closed2],
      [{ key: 'all', ids: ['c1', 'c2'] }],
      undefined,
      NOW,
    );
    expect(kinds(entries)).toEqual(['o1', 'closed', 'undo:all']);
    expect(entries[2]).toMatchObject({ kind: 'undo', title: null });
    // Nothing left to remove while the undo is pending.
    expect(entries[1]).toEqual({ kind: 'closedHeader', removableIds: [] });
  });

  it('returns nothing for an empty list', () => {
    expect(buildSavedEntries([], [], undefined, NOW)).toEqual([]);
  });

  it('hides roles whose DELETE is in flight, so they cannot reappear or be tapped again', () => {
    const entries = buildSavedEntries([open1, open2, closed1], [], new Set(['o1', 'c1']), NOW);
    expect(kinds(entries)).toEqual(['o2']);
  });

  it('keeps a committing closed role out of "Remove all closed"', () => {
    const entries = buildSavedEntries([closed1, closed2], [], new Set(['c1']), NOW);
    expect(entries[0]).toEqual({ kind: 'closedHeader', removableIds: ['c2'] });
  });

  it('shows a role again once its commit settles and the id leaves the set', () => {
    const committing = withoutIds(withIds(new Set(), ['o1']), ['o1']);
    expect(kinds(buildSavedEntries([open1], [], committing, NOW))).toEqual(['o1']);
  });
});

describe('withoutRoles', () => {
  it('drops the committed ids and keeps the order of the rest', () => {
    const out = withoutRoles([role('a'), role('b'), role('c')], ['b']);
    expect(out.map((r) => r.id)).toEqual(['a', 'c']);
  });
});

describe('withIds / withoutIds', () => {
  it('adds and removes ids without touching the input set', () => {
    const start = new Set(['a']);
    const added = withIds(start, ['b', 'c']);
    expect([...added].sort()).toEqual(['a', 'b', 'c']);
    expect([...withoutIds(added, ['a', 'c'])]).toEqual(['b']);
    expect([...start]).toEqual(['a']);
  });
});

describe('appendPage', () => {
  it('appends a page without duplicating roles already listed', () => {
    const out = appendPage([role('a'), role('b')], [role('b'), role('c')]);
    expect(out.map((r) => r.id)).toEqual(['a', 'b', 'c']);
  });
});
