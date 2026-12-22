import {
  BUNDLED_SKILL_LEVEL_LADDERS,
  SKILL_SCALES_KEEPING_ABSENT_LEVEL,
  skillLevelLadders,
  skillLevelOptionLabel,
  skillLevelValues,
  currentSkillLevels,
  pickerSkillLevels,
} from './skill-levels';
import { SkillLevelScaleValues } from '../shared/taxonomy/skill-taxonomy';

describe('bundled ladders', () => {
  it('cover all four scales, lowest first', () => {
    expect(Object.keys(BUNDLED_SKILL_LEVEL_LADDERS).sort()).toEqual([...SkillLevelScaleValues].sort());
    expect(skillLevelValues(BUNDLED_SKILL_LEVEL_LADDERS, 'LANG')).toEqual(['مبتدئ', 'متوسط', 'بطلاقة']);
    expect(skillLevelValues(BUNDLED_SKILL_LEVEL_LADDERS, 'PRO')).toEqual(['هوبي', 'متقدم', 'احترافي']);
  });

  it('use the wording agreed with the backend for BACKGROUND and LICENCE', () => {
    expect(BUNDLED_SKILL_LEVEL_LADDERS.BACKGROUND).toEqual([
      { value: 'على دراية', label: { ar: 'على دراية', en: 'Familiar' } },
      { value: 'اشتغلت فيه', label: { ar: 'اشتغلت فيه', en: 'Worked in it' } },
      { value: 'مؤهل', label: { ar: 'مؤهل', en: 'Qualified' } },
    ]);
    expect(BUNDLED_SKILL_LEVEL_LADDERS.LICENCE).toEqual([
      { value: 'بتعلم', label: { ar: 'بتعلم', en: 'Learner' } },
      { value: 'معايا رخصة', label: { ar: 'معايا رخصة', en: 'Licensed' } },
      { value: 'محترف', label: { ar: 'محترف', en: 'Professional' } },
    ]);
  });

  it('keep an absent level on BACKGROUND, LICENCE and the B3a scales', () => {
    expect(SKILL_SCALES_KEEPING_ABSENT_LEVEL).toEqual(['BACKGROUND', 'LICENCE', 'STUNT', 'ACCENT']);
  });

  it('carry the B3a stunt and accent ladders', () => {
    expect(skillLevelValues(BUNDLED_SKILL_LEVEL_LADDERS, 'STUNT')).toEqual(['من غير تأهيل', 'تحت التدريب', 'معتمد']);
    expect(skillLevelValues(BUNDLED_SKILL_LEVEL_LADDERS, 'ACCENT')).toEqual(['بتمرن', 'جاهز للأداء']);
  });
});

describe('skillLevelLadders', () => {
  it('is the bundled set when the server sends no levelScales (old server)', () => {
    expect(skillLevelLadders(undefined)).toBe(BUNDLED_SKILL_LEVEL_LADDERS);
    expect(skillLevelLadders([])).toBe(BUNDLED_SKILL_LEVEL_LADDERS);
  });

  it("uses the server's levels per scale and the bundled ones for the rest", () => {
    const ladders = skillLevelLadders([
      {
        key: 'PRO',
        levels: [
          { value: 'هوبي', label: { ar: 'هواية', en: 'Hobbyist' } },
          { value: 'احترافي', label: { ar: 'احترافي', en: 'Pro' } },
        ],
      },
      { key: 'LANG', levels: [] },
    ]);
    expect(skillLevelValues(ladders, 'PRO')).toEqual(['هوبي', 'احترافي']);
    expect(skillLevelOptionLabel(ladders, 'PRO', 'هوبي', 'ar')).toBe('هواية');
    // An empty scale reads as missing.
    expect(ladders.LANG).toBe(BUNDLED_SKILL_LEVEL_LADDERS.LANG);
    expect(ladders.LICENCE).toBe(BUNDLED_SKILL_LEVEL_LADDERS.LICENCE);
  });

  it('lists a repeated scale or value once (first wins)', () => {
    const ladders = skillLevelLadders([
      {
        key: 'LICENCE',
        levels: [
          { value: 'أ', label: { ar: 'أ', en: 'A' } },
          { value: 'أ', label: { ar: 'أ', en: 'A again' } },
        ],
      },
      { key: 'LICENCE', levels: [{ value: 'ب', label: { ar: 'ب', en: 'B' } }] },
    ]);
    expect(ladders.LICENCE).toEqual([{ value: 'أ', label: { ar: 'أ', en: 'A' } }]);
  });
});

describe('skillLevelOptionLabel', () => {
  it('passes an unknown level or a missing scale through as stored', () => {
    expect(skillLevelOptionLabel(BUNDLED_SKILL_LEVEL_LADDERS, 'LICENCE', 'قديم', 'en')).toBe('قديم');
    expect(skillLevelOptionLabel(BUNDLED_SKILL_LEVEL_LADDERS, null, 'متقدم', 'en')).toBe('متقدم');
    expect(skillLevelOptionLabel(BUNDLED_SKILL_LEVEL_LADDERS, 'BACKGROUND', 'مؤهل', 'en')).toBe('Qualified');
  });
});

describe('legacy levels (B3a)', () => {
  // The B3a PRO scale: two new rungs, Hobby ranked as Beginner and
  // Professional as Advanced, each right after the rung it ranks as.
  const ladders = skillLevelLadders([
    {
      key: 'PRO',
      levels: [
        { value: 'خبرة بسيطة', label: { ar: 'خبرة بسيطة', en: 'Beginner' } },
        { value: 'هوبي', label: { ar: 'هوبي', en: 'Hobby' } },
        { value: 'خبرة متوسطة', label: { ar: 'خبرة متوسطة', en: 'Intermediate' } },
        { value: 'متقدم', label: { ar: 'متقدم', en: 'Advanced' } },
        { value: 'احترافي', label: { ar: 'احترافي', en: 'Professional' } },
      ],
      legacyLevels: [
        { value: 'هوبي', label: { ar: 'هوبي', en: 'Hobby' }, rankAs: 'خبرة بسيطة' },
        { value: 'احترافي', label: { ar: 'احترافي', en: 'Professional' }, rankAs: 'متقدم' },
      ],
    },
  ]);

  it('keeps a stored legacy level valid and labelled', () => {
    expect(skillLevelValues(ladders, 'PRO')).toContain('هوبي');
    expect(skillLevelOptionLabel(ladders, 'PRO', 'احترافي', 'en')).toBe('Professional');
  });

  it('offers only the current rungs to criteria', () => {
    expect(currentSkillLevels(ladders, 'PRO').map((level) => level.label.en)).toEqual([
      'Beginner',
      'Intermediate',
      'Advanced',
    ]);
  });

  it("offers the current rungs plus the pick's own legacy level to a picker", () => {
    expect(pickerSkillLevels(ladders, 'PRO').map((level) => level.label.en)).toEqual([
      'Beginner',
      'Intermediate',
      'Advanced',
    ]);
    expect(pickerSkillLevels(ladders, 'PRO', 'احترافي').map((level) => level.label.en)).toEqual([
      'Beginner',
      'Intermediate',
      'Advanced',
      'Professional',
    ]);
  });
});
