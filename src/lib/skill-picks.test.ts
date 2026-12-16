import { BUNDLED_SKILL_LEVEL_LADDERS as L, skillLevelLadders } from './skill-levels';
import {
  defaultSkillLevel,
  normalizeSkillLevel,
  normalizeSkillPicks,
  rememberUnlistedPicks,
  skillPicksForSave,
} from './skill-picks';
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
    expect(normalizeSkillLevel('متقدم', 'PRO', L)).toBe('متقدم');
    expect(normalizeSkillLevel('بطلاقة', 'LANG', L)).toBe('بطلاقة');
  });

  it('falls back to the first level when the level is not on the scale', () => {
    expect(normalizeSkillLevel('احترافي', 'LANG', L)).toBe('مبتدئ');
    expect(normalizeSkillLevel('anything', 'PRO', L)).toBe('هوبي');
  });

  it('drops the level when the section has no scale, and keeps "no level"', () => {
    expect(normalizeSkillLevel('متقدم', null, L)).toBeUndefined();
    expect(normalizeSkillLevel(undefined, 'PRO', L)).toBeUndefined();
  });
});

describe('normalizeSkillPicks', () => {
  it('returns the same array when every level is valid', () => {
    const picks = [{ skill: 'سباحة', level: 'متقدم' }, { skill: 'طبخ' }, { skill: 'رقص', level: 'x' }];
    expect(normalizeSkillPicks(picks, seedIndex, L)).toBe(picks);
  });

  it('fixes levels after an admin changes or removes a section scale', () => {
    const picks = [
      { skill: 'جري', level: 'احترافي' }, // sport General: PRO → LANG
      { skill: 'عود', level: 'متقدم' }, // music: PRO → no scale
      { skill: 'سباحة', level: 'متقدم' }, // untouched section
      { skill: 'جيم' }, // no level stays no level
    ];
    expect(normalizeSkillPicks(picks, rescaledIndex, L)).toEqual([
      { skill: 'جري', level: 'مبتدئ' },
      { skill: 'عود' },
      { skill: 'سباحة', level: 'متقدم' },
      { skill: 'جيم' },
    ]);
  });

  it('leaves legacy free text alone, level and all', () => {
    const picks = [{ skill: 'حاجة اتكتبت بالإيد', level: 'متقدم' }];
    expect(normalizeSkillPicks(picks, rescaledIndex, L)).toBe(picks);
  });

  it('normalizes archived picks too (they are still in the index)', () => {
    expect(normalizeSkillPicks([{ skill: 'دبلجة', level: 'متقدم' }], seedIndex, L)).toEqual([
      { skill: 'دبلجة' },
    ]);
  });
});

/** A set-3 server: driving on LICENCE, carpentry on BACKGROUND, accents with no scale. */
const set3: SkillTaxonomyView = {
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
        { id: 's1', title: null, levels: 'LICENCE', skills: [skill('سيارة مانيوال')] },
        { id: 's2', title: null, levels: 'BACKGROUND', skills: [skill('نجارة')] },
        { id: 's3', title: null, levels: null, skills: [skill('لهجة بريطانية')] },
        { id: 's4', title: null, levels: 'PRO', skills: [skill('سباحة')] },
      ],
    },
  ],
};
const set3Index = buildSkillIndex(set3);

function skill(value: string) {
  return { id: value, value, label: { ar: value, en: value }, warn: false, hideForKids: false, archived: false };
}

describe('BACKGROUND and LICENCE scales (round 4 set 3)', () => {
  it('keep a level on their scale and fix one that is not', () => {
    expect(normalizeSkillLevel('معايا رخصة', 'LICENCE', L)).toBe('معايا رخصة');
    expect(normalizeSkillLevel('مؤهل', 'BACKGROUND', L)).toBe('مؤهل');
    expect(normalizeSkillLevel('احترافي', 'LICENCE', L)).toBe('بتعلم');
    expect(normalizeSkillLevel('بطلاقة', 'BACKGROUND', L)).toBe('على دراية');
  });

  it("follow the server's levelScales values when it sends them", () => {
    const ladders = skillLevelLadders([
      {
        key: 'LICENCE',
        levels: [
          { value: 'أ', label: { ar: 'أ', en: 'A' } },
          { value: 'ب', label: { ar: 'ب', en: 'B' } },
        ],
      },
    ]);
    expect(normalizeSkillLevel('ب', 'LICENCE', ladders)).toBe('ب');
    expect(normalizeSkillLevel('محترف', 'LICENCE', ladders)).toBe('أ');
    // Scales the server did not list keep the bundled ladder.
    expect(normalizeSkillLevel('مؤهل', 'BACKGROUND', ladders)).toBe('مؤهل');
  });

  it('start a fresh pick at the lowest level, and a section with no scale at none', () => {
    expect(defaultSkillLevel('LICENCE', L)).toBe('بتعلم');
    expect(defaultSkillLevel('BACKGROUND', L)).toBe('على دراية');
    expect(defaultSkillLevel(null, L)).toBeUndefined();
  });

  it('read a null level as no level', () => {
    expect(normalizeSkillPicks([{ skill: 'نجارة', level: null }], set3Index, L)).toEqual([
      { skill: 'نجارة' },
    ]);
  });
});

describe('skillPicksForSave', () => {
  it('sends no level as null on BACKGROUND/LICENCE, and leaves it out elsewhere', () => {
    expect(
      skillPicksForSave(
        [
          { skill: 'سيارة مانيوال' },
          { skill: 'نجارة', level: null },
          { skill: 'لهجة بريطانية' },
          { skill: 'سباحة' },
          { skill: 'حاجة اتكتبت بالإيد' },
        ],
        set3Index,
        L,
      ),
    ).toEqual([
      { skill: 'سيارة مانيوال', level: null },
      { skill: 'نجارة', level: null },
      { skill: 'لهجة بريطانية' },
      { skill: 'سباحة' },
      { skill: 'حاجة اتكتبت بالإيد' },
    ]);
  });

  it('keeps chosen levels, made valid for the scale', () => {
    expect(
      skillPicksForSave(
        [
          { skill: 'سيارة مانيوال', level: 'محترف' },
          { skill: 'سباحة', level: 'غلط' },
          { skill: 'لهجة بريطانية', level: 'متقدم' },
        ],
        set3Index,
        L,
      ),
    ).toEqual([
      { skill: 'سيارة مانيوال', level: 'محترف' },
      { skill: 'سباحة', level: 'هوبي' },
      { skill: 'لهجة بريطانية' },
    ]);
  });

  it('leaves out a BACKGROUND/LICENCE level this ladder does not hold, so the server keeps it', () => {
    const picks = [
      { skill: 'نجارة', level: 'غلط' },
      { skill: 'سيارة مانيوال', level: 'مستوى أحدث' },
    ];
    expect(skillPicksForSave(picks, set3Index, L)).toEqual([
      { skill: 'نجارة' },
      { skill: 'سيارة مانيوال' },
    ]);
    // The display still normalizes it to the lowest level.
    expect(normalizeSkillPicks(picks, set3Index, L)).toEqual([
      { skill: 'نجارة', level: 'على دراية' },
      { skill: 'سيارة مانيوال', level: 'بتعلم' },
    ]);
  });

  it('never sends null to an old server (no BACKGROUND/LICENCE sections there)', () => {
    const saved = skillPicksForSave(
      [{ skill: 'سيارة مانيوال' }, { skill: 'سباحة', level: null }, { skill: 'إنجليزي' }],
      seedIndex,
      L,
    );
    expect(saved).toEqual([{ skill: 'سيارة مانيوال' }, { skill: 'سباحة' }, { skill: 'إنجليزي' }]);
    expect(saved.some((pick) => pick.level === null)).toBe(false);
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
