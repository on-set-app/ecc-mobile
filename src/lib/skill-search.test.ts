import {
  SKILL_AUDIENCES,
  keepSeenInOrder,
  searchSkills,
  skillGroupsFor,
  unlistedSkills,
} from './skill-search';
import { SKILL_GROUPS } from '../shared/taxonomy/skills';

const adult = skillGroupsFor(SKILL_AUDIENCES.ADULT);
const kid = skillGroupsFor(SKILL_AUDIENCES.KID);
const values = (hits: ReturnType<typeof searchSkills>) => hits.map((h) => h.value);

describe('skillGroupsFor', () => {
  it('keeps taxonomy order and drops the kid-only school group for adults', () => {
    expect(adult.map((g) => g.id)).toEqual(
      SKILL_GROUPS.filter((g) => g.kidOnly !== true).map((g) => g.id),
    );
    expect(adult[0].id).toBe('perform');
    expect(adult.some((g) => g.id === 'school')).toBe(false);
  });

  it('drops kidHide groups and items for kids, keeps school', () => {
    expect(kid.some((g) => g.id === 'drive')).toBe(false);
    expect(kid.some((g) => g.id === 'school')).toBe(true);
    const kidValues = kid.flatMap((g) => g.subs.flatMap((s) => s.items.map((i) => i.value)));
    expect(kidValues).not.toContain('Stunts');
    expect(kidValues).not.toContain('طيران درون');
  });
});

describe('searchSkills', () => {
  it('returns nothing for an empty or blank query', () => {
    expect(searchSkills('', adult)).toEqual([]);
    expect(searchSkills('   ', adult)).toEqual([]);
  });

  it('finds by English label, case-insensitively, across every group', () => {
    const hits = searchSkills('DANCE', adult);
    expect(values(hits)).toEqual(
      expect.arrayContaining(['رقص شرقي', 'رقص شعبي وفلكلور', 'رقص معاصر', 'تحطيب']),
    );
    expect(hits.every((h) => h.groupId === 'move')).toBe(true);
  });

  it('finds by the Arabic value whatever the UI language', () => {
    expect(values(searchSkills('سباحة', adult))).toEqual(['سباحة']);
  });

  it('folds Arabic spelling variants (taa marbuta, alef forms, the article)', () => {
    // "سباحه" with a haa, "الباليه" with the article, "اكروبات" without hamza.
    expect(values(searchSkills('سباحه', adult))).toContain('سباحة');
    expect(values(searchSkills('الباليه', adult))).toContain('باليه');
    expect(values(searchSkills('اكروبات', adult))).toContain('أكروبات');
  });

  it('ranks an exact name before a word prefix before a substring', () => {
    const hits = values(searchSkills('box', adult));
    // "Boxing" (prefix) before "Kickboxing" (inside a word) and "Beatbox".
    expect(hits.indexOf('بوكس')).toBeLessThan(hits.indexOf('كيك بوكسينج'));
    expect(hits.indexOf('بوكس')).toBeLessThan(hits.indexOf('بيت بوكس'));
    expect(values(searchSkills('dj', adult))[0]).toBe('دي جي');
  });

  it('keeps taxonomy order within a tier', () => {
    const hits = searchSkills('ing', adult).filter((h) => h.groupId === 'sport');
    const sportOrder = SKILL_GROUPS.find((g) => g.id === 'sport')!
      .subs.flatMap((s) => s.items.map((i) => i.value));
    const positions = hits.map((h) => sportOrder.indexOf(h.value));
    expect(positions).toEqual([...positions].sort((a, b) => a - b));
  });

  it('carries the group, the subgroup title and its level scale as context', () => {
    const [english] = searchSkills('English', adult);
    expect(english.value).toBe('إنجليزي');
    expect(english.groupId).toBe('talk');
    expect(english.groupName.en).toBe('Voice & languages');
    expect(english.subTitle?.en).toBe('Foreign languages');
    expect(english.levels).toBe('LANG');
    expect(english.warn).toBe(false);
    const [stunts] = searchSkills('stunts', adult);
    expect(stunts.warn).toBe(true);
  });

  it('only searches the groups it is given', () => {
    expect(searchSkills('stunts', kid)).toEqual([]);
    expect(searchSkills('poetry', adult)).toEqual([]);
    expect(values(searchSkills('poetry', kid))).toEqual(['إلقاء شعر']);
  });
});

describe('unlistedSkills', () => {
  it('returns stored values the picker has no row for, in order', () => {
    expect(unlistedSkills(['سباحة', 'رقص', 'جيتار', 'تقديم'], adult)).toEqual(['رقص', 'تقديم']);
  });

  it('treats a skill hidden for this audience as unlisted, so it stays removable', () => {
    expect(unlistedSkills(['إلقاء شعر'], adult)).toEqual(['إلقاء شعر']);
    expect(unlistedSkills(['Stunts'], kid)).toEqual(['Stunts']);
  });

  it('de-duplicates', () => {
    expect(unlistedSkills(['رقص', 'رقص'], adult)).toEqual(['رقص']);
  });
});

describe('keepSeenInOrder', () => {
  it('keeps everything seen before and appends new values, without duplicates', () => {
    expect(keepSeenInOrder(['a', 'b'], ['b', 'c'])).toEqual(['a', 'b', 'c']);
    expect(keepSeenInOrder([], ['x'])).toEqual(['x']);
    expect(keepSeenInOrder(['a'], [])).toEqual(['a']);
  });
});
