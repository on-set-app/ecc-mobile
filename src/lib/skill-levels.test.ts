import {
  BUNDLED_SKILL_LEVEL_LADDERS,
  SKILL_SCALES_KEEPING_ABSENT_LEVEL,
  skillLevelLadders,
  skillLevelOptionLabel,
  skillLevelValues,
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

  it('keep an absent level only on BACKGROUND and LICENCE', () => {
    expect(SKILL_SCALES_KEEPING_ABSENT_LEVEL).toEqual(['BACKGROUND', 'LICENCE']);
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
