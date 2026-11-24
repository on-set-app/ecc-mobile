import { displaySkill, skillLabels, skillLevelLabel } from './skill-labels';
import {
  buildSkillIndex,
  SKILL_TAXONOMY_SEED,
  type SkillTaxonomyView,
} from '../shared/taxonomy/skill-taxonomy';

const snapshotOf = (taxonomy: SkillTaxonomyView) => ({ taxonomy, index: buildSkillIndex(taxonomy) });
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

describe('skillLevelLabel', () => {
  it('maps a stored Arabic level onto the skill scale in English', () => {
    expect(skillLevelLabel(seed.index, 'سباحة', 'احترافي', 'en')).toBe('Professional');
    expect(skillLevelLabel(seed.index, 'إنجليزي', 'بطلاقة', 'en')).toBe('Fluent');
    expect(skillLevelLabel(seed.index, 'سباحة', 'احترافي', 'ar')).toBe('احترافي');
  });

  it('passes through when there is no level, no scale or an unknown value', () => {
    expect(skillLevelLabel(seed.index, 'سباحة', undefined, 'en')).toBeUndefined();
    expect(skillLevelLabel(seed.index, 'رقص', 'متقدم', 'en')).toBe('متقدم');
    expect(skillLevelLabel(edited.index, 'سباحة', 'احترافي', 'en')).toBe('احترافي');
  });
});

describe('displaySkill', () => {
  it('uses the taxonomy label for stored values', () => {
    expect(displaySkill(seed, 'ركوب خيل', 'en')).toBe('Horseback riding');
    expect(displaySkill(seed, 'دراجة', 'ar')).toBe('عجلة');
    expect(displaySkill(edited, 'سباحة', 'ar')).toBe('عوم');
  });

  it('matches legacy English free text to its taxonomy entry', () => {
    expect(displaySkill(seed, 'horseback riding', 'ar')).toBe('ركوب خيل');
    expect(displaySkill(seed, ' Driving ', 'ar')).toBe('السواقة');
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
