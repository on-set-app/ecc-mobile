import { normalizeSkillLevel, normalizeSkillPicks, rememberUnlistedPicks } from './skill-picks';
import {
  buildSkillIndex,
  SKILL_TAXONOMY_SEED,
  type SkillTaxonomyView,
} from '../shared/taxonomy/skill-taxonomy';

const seedIndex = buildSkillIndex(SKILL_TAXONOMY_SEED);

/** Admin edits: sports "General" moved to the LANG scale, music lost its scale. */
const rescaled: SkillTaxonomyView = {
  ...SKILL_TAXONOMY_SEED,
  revision: 4,
  groups: SKILL_TAXONOMY_SEED.groups.map((group) => ({
    ...group,
    sections: group.sections.map((section) => {
      if (section.id === 'sks_sport_0') return { ...section, levels: 'LANG' as const };
      if (group.slug === 'music') return { ...section, levels: null };
      return section;
    }),
  })),
};
const rescaledIndex = buildSkillIndex(rescaled);

describe('normalizeSkillLevel', () => {
  it('keeps a level that is on the scale', () => {
    expect(normalizeSkillLevel('متقدم', 'PRO')).toBe('متقدم');
    expect(normalizeSkillLevel('بطلاقة', 'LANG')).toBe('بطلاقة');
  });

  it('falls back to the first level when the level is not on the scale', () => {
    expect(normalizeSkillLevel('احترافي', 'LANG')).toBe('مبتدئ');
    expect(normalizeSkillLevel('anything', 'PRO')).toBe('هوبي');
  });

  it('drops the level when the section has no scale, and keeps "no level"', () => {
    expect(normalizeSkillLevel('متقدم', null)).toBeUndefined();
    expect(normalizeSkillLevel(undefined, 'PRO')).toBeUndefined();
  });
});

describe('normalizeSkillPicks', () => {
  it('returns the same array when every level is valid', () => {
    const picks = [{ skill: 'سباحة', level: 'متقدم' }, { skill: 'طبخ' }, { skill: 'رقص', level: 'x' }];
    expect(normalizeSkillPicks(picks, seedIndex)).toBe(picks);
  });

  it('fixes levels after an admin changes or removes a section scale', () => {
    const picks = [
      { skill: 'جري', level: 'احترافي' }, // sport General: PRO → LANG
      { skill: 'عود', level: 'متقدم' }, // music: PRO → no scale
      { skill: 'سباحة', level: 'متقدم' }, // untouched section
      { skill: 'جيم' }, // no level stays no level
    ];
    expect(normalizeSkillPicks(picks, rescaledIndex)).toEqual([
      { skill: 'جري', level: 'مبتدئ' },
      { skill: 'عود' },
      { skill: 'سباحة', level: 'متقدم' },
      { skill: 'جيم' },
    ]);
  });

  it('leaves legacy free text alone, level and all', () => {
    const picks = [{ skill: 'حاجة اتكتبت بالإيد', level: 'متقدم' }];
    expect(normalizeSkillPicks(picks, rescaledIndex)).toBe(picks);
  });

  it('normalizes archived picks too (they are still in the index)', () => {
    expect(normalizeSkillPicks([{ skill: 'دبلجة', level: 'متقدم' }], seedIndex)).toEqual([
      { skill: 'دبلجة' },
    ]);
  });
});

describe('rememberUnlistedPicks', () => {
  it('adds newly unlisted picks in order and returns the same list when nothing changed', () => {
    const picks = [{ skill: 'رقص' }, { skill: 'تقديم', level: 'x' }];
    const seen = rememberUnlistedPicks([], ['رقص', 'تقديم'], picks);
    expect(seen).toEqual(picks);
    expect(rememberUnlistedPicks(seen, ['رقص', 'تقديم'], picks)).toBe(seen);
  });

  it('keeps an unticked entry so it can be re-ticked', () => {
    const seen = [{ skill: 'رقص' }];
    expect(rememberUnlistedPicks(seen, [], [])).toBe(seen);
  });

  it('follows the latest level while picked, so a re-tick restores the last choice', () => {
    // First seen at Hobby, then re-levelled to Advanced while offered again.
    const seen = [{ skill: 'عود', level: 'هوبي' }];
    const next = rememberUnlistedPicks(seen, [], [{ skill: 'عود', level: 'متقدم' }]);
    expect(next).toEqual([{ skill: 'عود', level: 'متقدم' }]);
    // Unticked: the remembered pick keeps that level.
    expect(rememberUnlistedPicks(next, [], [])).toBe(next);
  });
});
