import { DiscoverRoleView } from './discovery';
import { AddRoleInput, RoleView, UpdateRoleInput } from './project';
import { LEVEL_CRITERIA, LEVEL_CRITERIA_SCALES, ROLE_CRITERIA } from './role-criteria';
import { TalentSearchQuery } from './talent';

const ROLE = {
  title: 'Lead',
  category: 'ACTOR',
  description: 'A long enough role description.',
  payStatus: 'PAID',
  gender: 'FEMALE',
} as const;

describe('role criteria (UX phase B3a)', () => {
  it('ten criteria: four look lists, six level scales', () => {
    expect(ROLE_CRITERIA).toHaveLength(10);
    expect(LEVEL_CRITERIA.map((c) => LEVEL_CRITERIA_SCALES[c])).toEqual([
      'PRO',
      'LICENCE',
      'STUNT',
      'BACKGROUND',
      'LANG',
      'ACCENT',
    ]);
  });

  it('a new role may ask for them; absent means any', () => {
    expect(AddRoleInput.safeParse(ROLE).success).toBe(true);
    expect(
      AddRoleInput.safeParse({ ...ROLE, eyeColor: 'BLACK', hairColor: 'BALD', build: 'BROAD', stuntLevel: 'معتمد' })
        .success,
    ).toBe(true);
    expect(AddRoleInput.safeParse({ ...ROLE, eyeColor: 'PURPLE' }).success).toBe(false);
    expect(AddRoleInput.safeParse({ ...ROLE, build: null }).success).toBe(false);
  });

  it('an edit sets null for any', () => {
    expect(UpdateRoleInput.safeParse({ build: null, languageLevel: null }).success).toBe(true);
    expect(UpdateRoleInput.safeParse({ clothingSize: 'XXXL' }).success).toBe(false);
  });

  it('role views read them when sent, any string, and parse without them', () => {
    const view = RoleView.shape;
    expect(view.eyeColor.safeParse(undefined).success).toBe(true);
    expect(view.eyeColor.safeParse('VIOLET').success).toBe(true);
    expect(DiscoverRoleView.shape.accentLevel.safeParse(null).success).toBe(true);
  });

  it('talent search takes any stored gender and the ten filters', () => {
    expect(TalentSearchQuery.safeParse({ gender: 'PREFER_NOT_TO_SAY', hairColor: 'DARK_BROWN' }).success).toBe(true);
    expect(TalentSearchQuery.safeParse({ build: 'TALL' }).success).toBe(false);
  });
});
