import {
  ROLE_SKILLS_MAX,
  hasSkillOverlap,
  partitionRoleSkills,
  roleSkillBlock,
  toggleRoleSkill,
} from './role-skills';
import { buildSkillIndex, SKILL_TAXONOMY_SEED } from '../shared/taxonomy/skill-taxonomy';

const SEED_INDEX = buildSkillIndex(SKILL_TAXONOMY_SEED);

// Canonical taxonomy values (Arabic is the stored form).
const DRIVES_AUTO = 'سيارة أوتوماتيك';
const DRIVES_MANUAL = 'سيارة مانيوال';
const MOTORCYCLE = 'موتوسيكل';

describe('roleSkillBlock', () => {
  it('blocks a skill the other list already holds', () => {
    expect(roleSkillBlock(DRIVES_AUTO, [], [DRIVES_AUTO])).toBe('inOtherList');
  });

  it('blocks a new skill once the list is at the cap', () => {
    const full = Array.from({ length: ROLE_SKILLS_MAX }, (_, i) => `skill-${i}`);
    expect(roleSkillBlock(DRIVES_AUTO, full, [])).toBe('atCap');
  });

  it('never blocks a skill already picked — un-picking from a full list must work', () => {
    const full = Array.from({ length: ROLE_SKILLS_MAX - 1 }, (_, i) => `skill-${i}`);
    expect(roleSkillBlock(DRIVES_AUTO, [...full, DRIVES_AUTO], [])).toBeNull();
  });

  it('allows an unpicked skill below the cap', () => {
    expect(roleSkillBlock(DRIVES_AUTO, [DRIVES_MANUAL], [MOTORCYCLE])).toBeNull();
  });
});

describe('toggleRoleSkill', () => {
  it('appends at the end so the picked order is the order shown', () => {
    expect(toggleRoleSkill(MOTORCYCLE, [DRIVES_AUTO], [])).toEqual([
      DRIVES_AUTO,
      MOTORCYCLE,
    ]);
  });

  it('removes a picked skill', () => {
    expect(toggleRoleSkill(DRIVES_AUTO, [DRIVES_AUTO, MOTORCYCLE], [])).toEqual([
      MOTORCYCLE,
    ]);
  });

  it('returns the same reference when the add is refused', () => {
    const list = [DRIVES_MANUAL];
    expect(toggleRoleSkill(DRIVES_AUTO, list, [DRIVES_AUTO])).toBe(list);
  });

  it('removes free text the picker cannot show', () => {
    // The only way a legacy value leaves a list is a deliberate tap.
    expect(toggleRoleSkill('ركوب خيل بالسرج', ['ركوب خيل بالسرج'], [])).toEqual([]);
  });
});

describe('partitionRoleSkills', () => {
  it('keeps free text a producer typed before the composer existed', () => {
    const { known, legacy } = partitionRoleSkills(
      [DRIVES_AUTO, 'حاجة اتكتبت بالإيد', MOTORCYCLE],
      SEED_INDEX,
    );
    expect(known).toEqual([DRIVES_AUTO, MOTORCYCLE]);
    expect(legacy).toEqual(['حاجة اتكتبت بالإيد']);
  });

  it('keeps an archived skill on the side the picker cannot offer', () => {
    const { known, legacy } = partitionRoleSkills(['دبلجة', MOTORCYCLE], SEED_INDEX);
    expect(known).toEqual([MOTORCYCLE]);
    expect(legacy).toEqual(['دبلجة']);
  });
});

describe('hasSkillOverlap', () => {
  it('is true when the same skill sits in both lists', () => {
    expect(hasSkillOverlap([DRIVES_AUTO], [MOTORCYCLE, DRIVES_AUTO])).toBe(true);
  });

  it('is false for disjoint lists', () => {
    expect(hasSkillOverlap([DRIVES_AUTO], [MOTORCYCLE])).toBe(false);
  });
});

describe('hasSkillOverlap — trimmed like the schema', () => {
  it('sees a skill in both lists despite surrounding spaces', () => {
    expect(hasSkillOverlap(['تمثيل '], [' تمثيل'])).toBe(true);
    expect(hasSkillOverlap(['تمثيل'], ['رقص'])).toBe(false);
  });
});
