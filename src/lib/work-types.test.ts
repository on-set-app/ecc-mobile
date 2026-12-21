import { PICKABLE_TALENT_CATEGORIES } from '../shared/enums';
import { offeredCategories } from './talent-types';
import {
  canCheckWorkType,
  checkWorkTypes,
  toggleWorkType,
  toggleWorkTypeKind,
  workTypeChecklist,
  workTypeGroups,
  workTypesDraft,
  WORK_TYPES_MAX,
} from './work-types';

const groups = workTypeGroups(PICKABLE_TALENT_CATEGORIES);
const group = (tab: string) => groups.tabs.find((g) => g.tab === tab)!;

describe('workTypeGroups', () => {
  test('the three tabs with their kinds; content creator and voice over have none', () => {
    expect(groups.tabs).toEqual([
      { tab: 'ACTING', kinds: ['ACTOR', 'EXTRA'] },
      { tab: 'COMMERCIAL', kinds: ['COMMERCIAL_TALENT'] },
      { tab: 'MODELING', kinds: ['FASHION_MODEL', 'BEAUTY_MODEL', 'FITNESS_MODEL', 'PARTS_MODEL'] },
    ]);
    expect(groups.untabbed).toEqual(['CONTENT_CREATOR', 'VOICE_OVER']);
  });

  test('a held MODEL stays under Modeling so it can be removed; an unknown value has no tab', () => {
    const held = workTypeGroups(offeredCategories('set3', ['MODEL', 'STUNT_DOUBLE']));
    expect(held.tabs.find((g) => g.tab === 'MODELING')?.kinds).toContain('MODEL');
    expect(held.untabbed).toContain('STUNT_DOUBLE');
  });

  test('an older server: the old five', () => {
    const old = workTypeGroups(offeredCategories('pre-set3'));
    expect(old.tabs.find((g) => g.tab === 'MODELING')?.kinds).toEqual(['MODEL']);
    expect(old.untabbed).toEqual(['CONTENT_CREATOR']);
  });
});

describe('picking', () => {
  test('the draft checks the tabs the categories open', () => {
    expect(workTypesDraft(['FITNESS_MODEL', 'ACTOR', 'VOICE_OVER'])).toEqual({
      tabs: ['ACTING', 'MODELING'],
      categories: ['FITNESS_MODEL', 'ACTOR', 'VOICE_OVER'],
    });
  });

  test('checking a type with one kind picks it; with several, none yet', () => {
    const commercial = toggleWorkType(workTypesDraft([]), group('COMMERCIAL'));
    expect(commercial).toEqual({ tabs: ['COMMERCIAL'], categories: ['COMMERCIAL_TALENT'] });
    const acting = toggleWorkType(commercial, group('ACTING'));
    expect(acting).toEqual({ tabs: ['ACTING', 'COMMERCIAL'], categories: ['COMMERCIAL_TALENT'] });
  });

  test('unchecking a type drops its kinds, and only its kinds', () => {
    const draft = workTypesDraft(['ACTOR', 'EXTRA', 'FASHION_MODEL', 'CONTENT_CREATOR']);
    expect(toggleWorkType(draft, group('ACTING'))).toEqual({
      tabs: ['MODELING'],
      categories: ['FASHION_MODEL', 'CONTENT_CREATOR'],
    });
  });

  test('kinds toggle on and off', () => {
    const draft = toggleWorkTypeKind(workTypesDraft(['ACTOR']), 'EXTRA');
    expect(draft.categories).toEqual(['ACTOR', 'EXTRA']);
    expect(toggleWorkTypeKind(draft, 'ACTOR').categories).toEqual(['EXTRA']);
  });

  test('up to three work types', () => {
    expect(WORK_TYPES_MAX).toBe(3);
    const all = workTypesDraft(['ACTOR', 'COMMERCIAL_TALENT', 'BEAUTY_MODEL']);
    expect(canCheckWorkType(all)).toBe(false);
    const full = { ...all, tabs: ['ACTING', 'COMMERCIAL', 'MODELING'] as const };
    // Content creator and voice over are not work types: they never count.
    expect(toggleWorkTypeKind(full, 'VOICE_OVER').tabs).toHaveLength(3);
    expect(canCheckWorkType(workTypesDraft(['ACTOR']))).toBe(true);
  });
});

describe('checkWorkTypes', () => {
  test('the categories write, unknown values sent back untouched', () => {
    expect(checkWorkTypes(workTypesDraft(['ACTOR', 'FITNESS_MODEL']))).toEqual({
      ok: true,
      patch: { categories: ['ACTOR', 'FITNESS_MODEL'] },
    });
    expect(checkWorkTypes(workTypesDraft(['ACTOR', 'STUNT_DOUBLE']))).toEqual({
      ok: true,
      patch: { categories: ['ACTOR', 'STUNT_DOUBLE'] },
    });
  });

  test('a checked type needs a kind', () => {
    const draft = toggleWorkType(workTypesDraft(['ACTOR']), group('MODELING'));
    expect(checkWorkTypes(draft)).toEqual({ ok: false, errors: { empty: false, tabsWithoutKind: ['MODELING'] } });
  });

  test('a profile needs at least one type', () => {
    expect(checkWorkTypes(workTypesDraft([]))).toEqual({ ok: false, errors: { empty: true, tabsWithoutKind: [] } });
  });

  test('content creator alone is enough', () => {
    expect(checkWorkTypes(workTypesDraft(['CONTENT_CREATOR']))).toMatchObject({ ok: true });
  });
});

describe('workTypeChecklist', () => {
  const readiness = [
    {
      tab: 'ACTING' as const,
      ready: false,
      done: 3,
      total: 4,
      items: [
        { key: 'training', done: false },
        { key: 'playing_age', done: true },
        { key: 'showreel', done: true },
        { key: 'credit', done: true },
      ],
    },
  ];

  test('the saved type\'s items in checklist order with their marks', () => {
    expect(workTypeChecklist('ACTING', ['ACTOR'], readiness)).toEqual({
      done: 3,
      total: 4,
      ready: false,
      items: [
        { key: 'playing_age', done: true },
        { key: 'showreel', done: true },
        { key: 'credit', done: true },
        { key: 'training', done: false },
      ],
    });
  });

  test('none for a type not saved yet, or without readiness from the server', () => {
    expect(workTypeChecklist('ACTING', ['COMMERCIAL_TALENT'], readiness)).toBeNull();
    expect(workTypeChecklist('MODELING', ['FASHION_MODEL'], readiness)).toBeNull();
    expect(workTypeChecklist('ACTING', ['ACTOR'], undefined)).toBeNull();
  });
});
