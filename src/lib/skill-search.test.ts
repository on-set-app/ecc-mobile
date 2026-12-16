import {
  SKILL_AUDIENCES,
  keepSeenInOrder,
  offeredSkillValues,
  searchSkills,
  unlistedSkills,
} from './skill-search';
import {
  pickableGroups,
  SKILL_TAXONOMY_SEED,
  type SkillTaxonomyView,
} from '../shared/taxonomy/skill-taxonomy';

const adult = pickableGroups(SKILL_TAXONOMY_SEED, SKILL_AUDIENCES.ADULT);
const kid = pickableGroups(SKILL_TAXONOMY_SEED, SKILL_AUDIENCES.KID);
const values = (hits: ReturnType<typeof searchSkills>) => hits.map((h) => h.value);

/** The seed after an admin edit: a relabel, an archive, a new skill. */
function edited(): SkillTaxonomyView {
  return {
    revision: 3,
    groups: SKILL_TAXONOMY_SEED.groups.map((group) => ({
      ...group,
      sections: group.sections.map((section, sectionIndex) => ({
        ...section,
        skills: [
          ...section.skills.map((skill) => {
            if (skill.value === 'سباحة') return { ...skill, label: { ar: 'عوم', en: 'Swim' } };
            if (skill.value === 'جيتار') return { ...skill, archived: true };
            return skill;
          }),
          ...(group.slug === 'move' && sectionIndex === 0
            ? [
                {
                  id: 'sk_new',
                  value: 'رقص تنورة صوفي',
                  label: { ar: 'رقص تنورة صوفي', en: 'Sufi whirling' },
                  warn: false,
                  hideForKids: false,
                  archived: false,
                },
              ]
            : []),
        ],
      })),
    })),
  };
}

describe('pickable groups, as the pickers use them', () => {
  it('keeps taxonomy order and drops the kids-only school group for adults', () => {
    expect(adult.map((g) => g.slug)).toEqual(
      SKILL_TAXONOMY_SEED.groups.filter((g) => g.audience !== 'KIDS').map((g) => g.slug),
    );
    expect(adult[0].slug).toBe('perform');
    expect(adult.some((g) => g.slug === 'school')).toBe(false);
  });

  it('drops adults-only groups and hide-for-kids items for kids, keeps school', () => {
    expect(kid.some((g) => g.slug === 'drive')).toBe(false);
    expect(kid.some((g) => g.slug === 'school')).toBe(true);
    const kidValues = [...offeredSkillValues(kid)];
    expect(kidValues).not.toContain('Stunts');
    expect(kidValues).not.toContain('طيران درون');
  });

  it('no longer offers the retired voice-over skills', () => {
    const offered = offeredSkillValues(adult);
    expect(offered.has('تعليق صوتي')).toBe(false);
    expect(offered.has('دبلجة')).toBe(false);
    expect(offered.has('غناء')).toBe(true);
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
    expect(hits.every((h) => h.groupSlug === 'move')).toBe(true);
  });

  it('finds by the Arabic value whatever the UI language', () => {
    expect(values(searchSkills('سباحة', adult))).toEqual(['سباحة']);
  });

  it('finds by the Arabic label when it differs from the stored value', () => {
    // Seed relabel: بوكس is shown as "ملاكمة".
    expect(values(searchSkills('ملاكمة', adult))).toEqual(['بوكس']);
    expect(values(searchSkills('بوكس', adult))[0]).toBe('بوكس');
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
    const hits = searchSkills('ing', adult).filter((h) => h.groupSlug === 'sport');
    const sportOrder = [...offeredSkillValues(adult.filter((g) => g.slug === 'sport'))];
    const positions = hits.map((h) => sportOrder.indexOf(h.value));
    expect(positions).toEqual([...positions].sort((a, b) => a - b));
  });

  it('carries the label, the group, the section title and its level scale as context', () => {
    const [english] = searchSkills('English', adult);
    expect(english.value).toBe('إنجليزي');
    expect(english.label.en).toBe('English');
    expect(english.groupSlug).toBe('talk');
    expect(english.groupName.en).toBe('Voice & languages');
    expect(english.sectionTitle?.en).toBe('Foreign languages');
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

  it('follows admin edits: new labels and skills are found, archived ones are not', () => {
    const groups = pickableGroups(edited(), SKILL_AUDIENCES.ADULT);
    expect(values(searchSkills('swim', groups))).toEqual(['سباحة']);
    expect(values(searchSkills('عوم', groups))).toEqual(['سباحة']);
    expect(values(searchSkills('sufi', groups))).toEqual(['رقص تنورة صوفي']);
    expect(values(searchSkills('guitar', groups))).toEqual([]);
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

  it('treats an archived skill as unlisted, so a stored pick stays removable', () => {
    expect(unlistedSkills(['دبلجة', 'سباحة'], adult)).toEqual(['دبلجة']);
    const groups = pickableGroups(edited(), SKILL_AUDIENCES.ADULT);
    expect(unlistedSkills(['جيتار', 'عود'], groups)).toEqual(['جيتار']);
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

describe('set-3 taxonomy (round 4 set 3, B2)', () => {
  /** Voice acting back (un-archived values), a merged value archived, driving on LICENCE. */
  const set3: SkillTaxonomyView = {
    revision: 20,
    groups: [
      {
        id: 'g_voice',
        slug: 'voice',
        icon: 'mic',
        name: { ar: 'التمثيل الصوتي', en: 'Voice acting' },
        audience: 'ALL',
        archived: false,
        sections: [
          {
            id: 's_voice',
            title: null,
            levels: 'PRO',
            skills: [
              { id: 'k1', value: 'تعليق صوتي', label: { ar: 'فويس أوفر', en: 'Voice-over' }, warn: false, hideForKids: false, archived: false },
              { id: 'k2', value: 'دبلجة', label: { ar: 'دبلجة', en: 'Dubbing' }, warn: false, hideForKids: false, archived: false },
            ],
          },
        ],
      },
      {
        id: 'g_drive',
        slug: 'drive',
        icon: 'car',
        name: { ar: 'السواقة', en: 'Driving' },
        audience: 'ALL',
        archived: false,
        sections: [
          {
            id: 's_drive',
            title: null,
            levels: 'LICENCE',
            skills: [
              { id: 'k3', value: 'سيارة مانيوال', label: { ar: 'عربية مانيوال', en: 'Manual car' }, warn: false, hideForKids: false, archived: false },
              { id: 'k4', value: 'سيارة قديمة', label: { ar: 'عربية قديمة', en: 'Old car' }, warn: false, hideForKids: false, archived: true },
            ],
          },
        ],
      },
    ],
  };
  const groups = pickableGroups(set3, SKILL_AUDIENCES.ADULT);

  it('finds a relabelled skill by its old stored value and by its new label', () => {
    expect(values(searchSkills('تعليق صوتي', groups))).toEqual(['تعليق صوتي']);
    expect(values(searchSkills('فويس', groups))).toEqual(['تعليق صوتي']);
  });

  it('offers un-archived voice skills again and carries the new scale', () => {
    expect(offeredSkillValues(groups).has('دبلجة')).toBe(true);
    expect(searchSkills('manual', groups)[0].levels).toBe('LICENCE');
  });

  it('never offers an archived (merged away) skill, but keeps a stored pick of it listed', () => {
    expect(values(searchSkills('old car', groups))).toEqual([]);
    expect(unlistedSkills(['سيارة قديمة', 'دبلجة'], groups)).toEqual(['سيارة قديمة']);
  });
});
