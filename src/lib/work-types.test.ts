import { offeredCategories, TALENT_CATEGORY_CHOICES } from './talent-types';
import {
  checkWorkTypes,
  toggleWorkType,
  toggleWorkTypeKind,
  toggleWorkTypeModelingKind,
  workTypeChecklist,
  workTypeGroups,
  workTypesDraft,
} from './work-types';

const groups = workTypeGroups(TALENT_CATEGORY_CHOICES);
const group = (tab: string) => groups.tabs.find((g) => g.tab === tab)!;

describe('workTypeGroups', () => {
  test('the design\'s 5: one kind per tab; content creator and voice talent have none', () => {
    expect(groups.tabs).toEqual([
      { tab: 'ACTING', kinds: ['ACTOR'] },
      { tab: 'COMMERCIAL', kinds: ['COMMERCIAL_TALENT'] },
      { tab: 'MODELING', kinds: ['MODEL'] },
    ]);
    expect(groups.untabbed).toEqual(['CONTENT_CREATOR', 'VOICE_OVER']);
  });

  test('held EXTRA and modeling types fold into their tab\'s one kind; an unknown value has no tab', () => {
    const held = workTypeGroups(offeredCategories('set3', ['EXTRA', 'FASHION_MODEL', 'STUNT_DOUBLE']));
    expect(held.tabs.find((g) => g.tab === 'ACTING')?.kinds).toEqual(['ACTOR']);
    expect(held.tabs.find((g) => g.tab === 'MODELING')?.kinds).toEqual(['MODEL']);
    expect(held.untabbed).toEqual(['CONTENT_CREATOR', 'VOICE_OVER', 'STUNT_DOUBLE']);
  });

  test('an older server: the ones it knows', () => {
    const old = workTypeGroups(offeredCategories('pre-set3'));
    expect(old.tabs.find((g) => g.tab === 'MODELING')?.kinds).toEqual(['MODEL']);
    expect(old.untabbed).toEqual(['CONTENT_CREATOR']);
  });
});

describe('picking', () => {
  test('the draft checks the tabs the categories open', () => {
    expect(workTypesDraft(['FITNESS_MODEL', 'EXTRA', 'VOICE_OVER'])).toEqual({
      tabs: ['ACTING', 'MODELING'],
      categories: ['FITNESS_MODEL', 'EXTRA', 'VOICE_OVER'],
    });
  });

  test('checking a type picks its one kind; one already held as an old value is not added again', () => {
    const commercial = toggleWorkType(workTypesDraft([]), group('COMMERCIAL'));
    expect(commercial).toEqual({ tabs: ['COMMERCIAL'], categories: ['COMMERCIAL_TALENT'] });
    const model = toggleWorkType(commercial, group('MODELING'));
    expect(model).toEqual({ tabs: ['COMMERCIAL', 'MODELING'], categories: ['COMMERCIAL_TALENT', 'MODEL'] });
    const extra = workTypesDraft(['EXTRA']);
    expect(toggleWorkType({ tabs: [], categories: extra.categories }, group('ACTING')).categories).toEqual(['EXTRA']);
  });

  test('unchecking a type drops every value it shows, and only those', () => {
    const draft = workTypesDraft(['ACTOR', 'EXTRA', 'FASHION_MODEL', 'CONTENT_CREATOR']);
    expect(toggleWorkType(draft, group('ACTING'))).toEqual({
      tabs: ['MODELING'],
      categories: ['FASHION_MODEL', 'CONTENT_CREATOR'],
    });
    expect(toggleWorkType(draft, group('MODELING')).categories).toEqual(['ACTOR', 'EXTRA', 'CONTENT_CREATOR']);
  });

  test('untabbed kinds toggle on and off', () => {
    const draft = toggleWorkTypeKind(workTypesDraft(['ACTOR']), 'VOICE_OVER');
    expect(draft.categories).toEqual(['ACTOR', 'VOICE_OVER']);
    expect(toggleWorkTypeKind(draft, 'VOICE_OVER').categories).toEqual(['ACTOR']);
  });

  test('content creator and voice talent add no tab', () => {
    const all = workTypesDraft(['ACTOR', 'COMMERCIAL_TALENT', 'BEAUTY_MODEL']);
    expect(toggleWorkTypeKind(all, 'VOICE_OVER').tabs).toEqual(all.tabs);
  });

  test('the kind of modeling: the first replaces MODEL, the last one dropped brings MODEL back', () => {
    const model = workTypesDraft(['ACTOR', 'MODEL', 'VOICE_OVER']);
    const fashion = toggleWorkTypeModelingKind(model, 'FASHION_MODEL');
    expect(fashion.categories).toEqual(['ACTOR', 'FASHION_MODEL', 'VOICE_OVER']);
    const both = toggleWorkTypeModelingKind(fashion, 'PARTS_MODEL');
    expect(both.categories).toEqual(['ACTOR', 'FASHION_MODEL', 'VOICE_OVER', 'PARTS_MODEL']);
    expect(toggleWorkTypeModelingKind(both, 'FASHION_MODEL').categories).toEqual([
      'ACTOR',
      'VOICE_OVER',
      'PARTS_MODEL',
    ]);
    expect(toggleWorkTypeModelingKind(fashion, 'FASHION_MODEL').categories).toEqual(['ACTOR', 'MODEL', 'VOICE_OVER']);
    expect(checkWorkTypes(fashion)).toEqual({ ok: true, patch: { categories: ['ACTOR', 'FASHION_MODEL', 'VOICE_OVER'] } });
  });
});

describe('checkWorkTypes', () => {
  test('the categories write: old and unknown values sent back untouched', () => {
    expect(checkWorkTypes(workTypesDraft(['EXTRA', 'BEAUTY_MODEL']))).toEqual({
      ok: true,
      patch: { categories: ['EXTRA', 'BEAUTY_MODEL'] },
    });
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
    const draft = { tabs: ['ACTING', 'MODELING'] as const, categories: ['ACTOR'] };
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
