import { displaySkill, skillLabels, skillLevelLabel } from './skill-labels';
import { snapshotOf } from './skill-taxonomy-store';
import { SKILL_TAXONOMY_SEED, type SkillTaxonomyView } from '../shared/taxonomy/skill-taxonomy';

const seed = snapshotOf(SKILL_TAXONOMY_SEED);

/** An admin relabelled swimming, archived the music group and moved swimming off its scale. */
const edited = snapshotOf({
  revision: 9,
  groups: SKILL_TAXONOMY_SEED.groups.map((group) => ({
    ...group,
    archived: group.slug === 'music' ? true : group.archived,
    sections: group.sections.map((section) => ({
      ...section,
      levels: section.skills.some((s) => s.value === 'سباحة') ? null : section.levels,
      skills: section.skills.map((skill) =>
        skill.value === 'سباحة' ? { ...skill, label: { ar: 'عوم', en: 'Swim' } } : skill,
      ),
    })),
  })),
});

describe('skillLabels', () => {
  it('maps known values in either language and passes unknown values through', () => {
    expect(skillLabels(seed.index, ['سباحة', 'رقص'], 'en')).toEqual(['Swimming', 'رقص']);
    expect(skillLabels(seed.index, ['بوكس'], 'ar')).toEqual(['ملاكمة']);
  });

  it('follows the live copy, archived skills included', () => {
    expect(skillLabels(edited.index, ['سباحة', 'عود'], 'en')).toEqual(['Swim', 'Oud']);
    expect(skillLabels(edited.index, ['سباحة'], 'ar')).toEqual(['عوم']);
  });
});

/** A set-3 server: driving on LICENCE, carpentry on BACKGROUND, labels as data. */
const set3Taxonomy: SkillTaxonomyView = {
  revision: 12,
  groups: [
    {
      id: 'g1',
      slug: 'drive',
      icon: 'car',
      name: { ar: 'السواقة', en: 'Driving' },
      audience: 'ALL',
      archived: false,
      sections: [
        {
          id: 's1',
          title: null,
          levels: 'LICENCE',
          skills: [
            { id: 'k1', value: 'سيارة مانيوال', label: { ar: 'عربية مانيوال', en: 'Manual car' }, warn: false, hideForKids: false, archived: false },
          ],
        },
      ],
    },
    {
      id: 'g2',
      slug: 'background',
      icon: 'wrench.and.screwdriver',
      name: { ar: 'خلفية مهنية', en: 'Professional background' },
      audience: 'ADULTS',
      archived: false,
      sections: [
        {
          id: 's2',
          title: null,
          levels: 'BACKGROUND',
          skills: [
            { id: 'k2', value: 'نجارة', label: { ar: 'نجارة', en: 'Carpentry' }, warn: false, hideForKids: false, archived: false },
          ],
        },
      ],
    },
  ],
  levelScales: [
    {
      key: 'PRO',
      levels: [
        { value: 'هوبي', label: { ar: 'هواية', en: 'Hobbyist' } },
        { value: 'متقدم', label: { ar: 'متقدم', en: 'Advanced' } },
        { value: 'احترافي', label: { ar: 'احترافي', en: 'Pro' } },
      ],
    },
    {
      key: 'LICENCE',
      levels: [
        { value: 'بتعلم', label: { ar: 'بتعلم', en: 'Learning' } },
        { value: 'معايا رخصة', label: { ar: 'معايا رخصة', en: 'Licensed' } },
        { value: 'محترف', label: { ar: 'محترف', en: 'Professional' } },
      ],
    },
  ],
};
const set3 = snapshotOf(set3Taxonomy);

describe('skillLevelLabel', () => {
  it('maps a stored Arabic level onto the skill scale in English', () => {
    expect(skillLevelLabel(seed, 'سباحة', 'احترافي', 'en')).toBe('Professional');
    expect(skillLevelLabel(seed, 'إنجليزي', 'بطلاقة', 'en')).toBe('Fluent');
    expect(skillLevelLabel(seed, 'سباحة', 'احترافي', 'ar')).toBe('احترافي');
  });

  it('passes through when there is no level, no scale or an unknown value', () => {
    expect(skillLevelLabel(seed, 'سباحة', undefined, 'en')).toBeUndefined();
    expect(skillLevelLabel(seed, 'سباحة', null, 'en')).toBeUndefined();
    expect(skillLevelLabel(seed, 'رقص', 'متقدم', 'en')).toBe('متقدم');
    expect(skillLevelLabel(edited, 'سباحة', 'احترافي', 'en')).toBe('احترافي');
    expect(skillLevelLabel(set3, 'سيارة مانيوال', 'مستوى قديم', 'en')).toBe('مستوى قديم');
  });

  it("reads labels from the server's levelScales, in both languages", () => {
    expect(skillLevelLabel(set3, 'سيارة مانيوال', 'معايا رخصة', 'en')).toBe('Licensed');
    expect(skillLevelLabel(set3, 'سيارة مانيوال', 'بتعلم', 'en')).toBe('Learning');
  });

  it('falls back to the bundled ladder for a scale the server did not list', () => {
    // set3Taxonomy lists no BACKGROUND scale: the agreed wording applies.
    expect(skillLevelLabel(set3, 'نجارة', 'اشتغلت فيه', 'en')).toBe('Worked in it');
    expect(skillLevelLabel(set3, 'نجارة', 'مؤهل', 'ar')).toBe('مؤهل');
  });
});

describe('displaySkill', () => {
  it('uses the taxonomy label for stored values', () => {
    expect(displaySkill(seed, 'ركوب خيل', 'en')).toBe('Horseback riding');
    expect(displaySkill(seed, 'دراجة', 'ar')).toBe('دراجة هوائية');
    expect(displaySkill(edited, 'سباحة', 'ar')).toBe('عوم');
  });

  it('matches legacy English free text to its taxonomy entry', () => {
    expect(displaySkill(seed, 'horseback riding', 'ar')).toBe('ركوب خيل');
    expect(displaySkill(seed, ' Driving ', 'ar')).toBe('القيادة');
    expect(displaySkill(edited, 'swim', 'ar')).toBe('عوم');
  });

  it('keeps an archived skill readable', () => {
    expect(displaySkill(seed, 'دبلجة', 'en')).toBe('Dubbing');
    expect(displaySkill(edited, 'عود', 'en')).toBe('Oud');
  });

  it('passes anything unmatched through as stored', () => {
    expect(displaySkill(seed, 'حاجة اتكتبت بالإيد', 'en')).toBe('حاجة اتكتبت بالإيد');
  });
});
