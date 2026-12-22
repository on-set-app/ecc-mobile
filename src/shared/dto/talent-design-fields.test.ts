import {
  CreateTalentProfileInput,
  ExternalCreditView,
  TalentPublicView,
  UpdateTalentProfileInput,
} from './talent';

// The design profile fields (UX phase B9) in the shared schemas, as the
// backend has them: all optional, null erases, lists deduplicated.

describe('B9 in the update schema', () => {
  test('nothing is required: {} stays {}', () => {
    expect(UpdateTalentProfileInput.parse({})).toEqual({});
  });

  test('nationality: any case in, upper case out; a code off the list is refused', () => {
    expect(UpdateTalentProfileInput.parse({ nationality: ' eg ' })).toEqual({ nationality: 'EG' });
    expect(UpdateTalentProfileInput.safeParse({ nationality: 'EGY' }).success).toBe(false);
    expect(UpdateTalentProfileInput.parse({ nationality: null })).toEqual({ nationality: null });
  });

  test('lists are deduplicated; null and [] both pass', () => {
    expect(UpdateTalentProfileInput.parse({ actingGenres: ['DRAMA', 'DRAMA'] })).toEqual({ actingGenres: ['DRAMA'] });
    expect(UpdateTalentProfileInput.parse({ contentTypes: [] })).toEqual({ contentTypes: [] });
    expect(UpdateTalentProfileInput.parse({ contentTypes: null })).toEqual({ contentTypes: null });
  });

  test('a value off its list is refused at its key', () => {
    const result = UpdateTalentProfileInput.safeParse({ facialHair: 'SIDEBURNS' });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.path).toEqual(['facialHair']);
  });

  test('create takes none of them', () => {
    const base = {
      displayName: 'Omar Hassan',
      dob: '1995-01-01T00:00:00.000Z',
      gender: 'MALE',
      governorate: 'Alexandria',
      categories: ['ACTOR'],
    };
    expect(CreateTalentProfileInput.safeParse(base).success).toBe(true);
  });
});

describe('B9 on the read views: optional on the wire', () => {
  test('an older credit (no format, no billing) still parses', () => {
    expect(
      ExternalCreditView.safeParse({ id: 'c1', title: 'Short', url: null, year: 2026, client: null, note: null }).success,
    ).toBe(true);
    expect(
      ExternalCreditView.parse({
        id: 'c1',
        title: 'Short',
        url: null,
        year: 2026,
        client: null,
        note: null,
        projectTypeKey: 'short-film',
        billing: 'SUPPORTING',
      }).billing,
    ).toBe('SUPPORTING');
  });

  test('TalentPublicView has the keys as optional', () => {
    const shape = TalentPublicView.shape;
    for (const key of [
      'nationality',
      'facialHair',
      'remoteWork',
      'workSchedule',
      'actingExperience',
      'commercialExperience',
      'modelingExperience',
      'specializations',
      'actingGenres',
      'rolePreferences',
      'modelingPreferences',
      'onCameraSpeaking',
      'preferredIndustries',
      'contentTypes',
    ] as const) {
      expect(shape[key].safeParse(undefined).success).toBe(true);
    }
  });
});
