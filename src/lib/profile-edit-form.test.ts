import { UpdateTalentProfileInput, type TalentPublicView } from '../shared/dto/talent';

import {
  changedFields,
  profileEditFormOf,
  profileEditPatch,
  refreshUntouched,
  type ProfileEditForm,
  type ProfileEditPatchContext,
} from './profile-edit-form';
import { BUNDLED_SKILL_LEVEL_LADDERS } from './skill-levels';

// Edit profile's PATCH: only what changed here, null to erase a bio, and
// never a cleared height or weight reported as saved while the server keeps
// the old value.

const STORED = {
  displayName: 'Mona Adel',
  bio: 'Actor based in Cairo.',
  heightCm: 168,
  weightKg: 60,
  skillsDetailed: [{ skill: 'سباحة' }],
  dialects: ['EGYPTIAN_CAIRENE'],
  governorate: 'CAIRO',
  languages: ['Arabic', 'English'],
  gender: 'FEMALE',
  genderIdentity: 'FEMALE',
  primaryPhotoUrl: 'https://cdn.example/a.jpg',
  socialLinks: [{ platform: 'INSTAGRAM', url: 'https://instagram.com/mona' }],
} as unknown as TalentPublicView;

const CONTEXT: ProfileEditPatchContext = {
  skillIndex: new Map(),
  skillLevels: BUNDLED_SKILL_LEVEL_LADDERS,
  newValueLists: true,
};

function opened(over: Partial<TalentPublicView> = {}): ProfileEditForm {
  return profileEditFormOf({ ...STORED, ...over } as TalentPublicView);
}

function edited(change: Partial<ProfileEditForm>): ProfileEditForm {
  return { ...opened(), ...change };
}

describe('only the fields changed here are sent', () => {
  test('nothing changed: an empty body, and nothing counts as unsaved', () => {
    expect(changedFields(opened(), opened())).toEqual([]);
    expect(profileEditPatch(opened(), opened(), CONTEXT)).toEqual({});
  });

  test('one field changed: only that field goes', () => {
    const patch = profileEditPatch(opened(), edited({ displayName: 'Mona A.' }), CONTEXT);
    expect(patch).toEqual({ displayName: 'Mona A.' });
  });

  test('social links go only when a row changed, so a link saved elsewhere is not written over', () => {
    expect(profileEditPatch(opened(), edited({ bio: 'New bio' }), CONTEXT)).not.toHaveProperty('socialLinks');
    const socialRaw = { ...opened().socialRaw, TIKTOK: '@mona' };
    const patch = profileEditPatch(opened(), edited({ socialRaw }), CONTEXT);
    expect(patch.socialLinks).toEqual([
      { platform: 'INSTAGRAM', url: expect.stringContaining('instagram.com/mona') },
      { platform: 'TIKTOK', url: expect.stringContaining('tiktok.com/@mona') },
    ]);
  });

  test('a new photo is not an unsaved change: it saved when it uploaded', () => {
    expect(changedFields(opened(), edited({ photoUrl: 'https://cdn.example/b.jpg' }))).toEqual([]);
  });

  test('ticking a language off and on again is no change', () => {
    expect(changedFields(opened(), edited({ languages: ['English', 'Arabic'] }))).toEqual([]);
  });

  test('spaces around a name or a bio are no change', () => {
    expect(changedFields(opened(), edited({ displayName: ' Mona Adel ', bio: 'Actor based in Cairo. ' }))).toEqual([]);
  });

  test('a changed gender sends the key and, where stored, the identity', () => {
    const patch = profileEditPatch(opened(), edited({ gender: 'NON_BINARY' }), CONTEXT);
    expect(patch).toEqual({ gender: 'OTHER', genderIdentity: 'NON_BINARY' });
    expect(profileEditPatch(opened(), edited({ gender: 'MALE' }), { ...CONTEXT, newValueLists: false })).toEqual({
      gender: 'MALE',
    });
  });

  test('the body passes the shared schema', () => {
    const patch = profileEditPatch(
      opened(),
      edited({ heightCm: '172', languages: ['Arabic'], hasTattoo: true, tattooLocation: 'Left arm' }),
      CONTEXT,
    );
    const parsed = UpdateTalentProfileInput.safeParse(patch);
    expect(parsed.success).toBe(true);
    expect(parsed.data).toEqual({ heightCm: 172, languages: ['Arabic'], hasTattoo: true, tattooLocation: 'Left arm' });
  });
});

describe('a cleared field', () => {
  test('a cleared bio goes as null, which erases it', () => {
    const patch = profileEditPatch(opened(), edited({ bio: '   ' }), CONTEXT);
    expect(patch).toEqual({ bio: null });
    expect(UpdateTalentProfileInput.safeParse(patch).success).toBe(true);
  });

  test('a cleared height or weight goes as null, which erases it', () => {
    const patch = profileEditPatch(opened(), edited({ heightCm: '', weightKg: ' ' }), CONTEXT);
    expect(patch).toEqual({ heightCm: null, weightKg: null });
    const parsed = UpdateTalentProfileInput.safeParse(patch);
    expect(parsed.success).toBe(true);
    expect(parsed.data).toEqual({ heightCm: null, weightKg: null });
  });

  test('a height that was never set and stays empty is not sent', () => {
    const base = opened({ heightCm: null } as Partial<TalentPublicView>);
    expect(profileEditPatch(base, base, CONTEXT)).toEqual({});
  });
});

describe('coming back to the screen', () => {
  test('fields not touched take the fresh value; touched ones stay as typed', () => {
    const base = opened();
    const form = { ...base, displayName: 'Typed here' };
    const fresh = opened({
      displayName: 'Saved elsewhere',
      weightKg: 62,
      socialLinks: [{ platform: 'YOUTUBE', url: 'https://youtube.com/@mona' }],
    } as Partial<TalentPublicView>);
    const next = refreshUntouched(base, form, fresh);
    expect(next.form.displayName).toBe('Typed here');
    expect(next.form.weightKg).toBe('62');
    expect(next.form.socialRaw.YOUTUBE).not.toBe('');
    expect(next.form.socialRaw.INSTAGRAM).toBe('');
    expect(next.baseline).toBe(fresh);
    // Save then sends the typed name only, never the old weight or links.
    expect(profileEditPatch(next.baseline, next.form, CONTEXT)).toEqual({ displayName: 'Typed here' });
  });

  test('a touched field that now matches the server is no longer unsaved', () => {
    const base = opened();
    const form = { ...base, heightCm: '170' };
    const fresh = opened({ heightCm: 170 } as Partial<TalentPublicView>);
    const next = refreshUntouched(base, form, fresh);
    expect(changedFields(next.baseline, next.form)).toEqual([]);
  });
});

describe('the Look & sizes and Work & experience answers', () => {
  test('a cleared shoe size or scars goes as null; a picked answer goes as picked', () => {
    const base = opened({ shoeSizeEu: 41, scars: 'Small scar', skinTone: 'TAN' } as Partial<TalentPublicView>);
    const patch = profileEditPatch(
      base,
      { ...base, shoeSizeEu: '', scars: ' ', skinTone: 'FAIR', hasBraces: false, fears: ['ماء'] },
      CONTEXT,
    );
    expect(patch).toEqual({ shoeSizeEu: null, scars: null, skinTone: 'FAIR', hasBraces: false, fears: ['ماء'] });
    expect(UpdateTalentProfileInput.safeParse(patch).success).toBe(true);
  });

  test('the tattoo place goes only with a tattoo, and answering No is no place change', () => {
    const base = opened({ hasTattoo: true, tattooLocation: 'Arm' } as Partial<TalentPublicView>);
    expect(profileEditPatch(base, { ...base, hasTattoo: false }, CONTEXT)).toEqual({ hasTattoo: false });
    expect(profileEditPatch(base, { ...base, tattooLocation: 'Back' }, CONTEXT)).toEqual({ tattooLocation: 'Back' });
  });

  test('only the fields of the page asked for are sent', () => {
    const form = edited({ displayName: 'Mona A.', heightCm: '170', bio: 'New' });
    expect(profileEditPatch(opened(), form, CONTEXT, ['heightCm', 'weightKg'])).toEqual({ heightCm: 170 });
    expect(changedFields(opened(), form, ['displayName', 'gender'])).toEqual(['displayName']);
  });
});

describe('blood type, marital status, education and allergies are no longer asked', () => {
  test('a stored answer is never sent back, cleared or overwritten', () => {
    const stored = opened({
      bloodType: 'O_POS',
      maritalStatus: 'MARRIED',
      educationLevel: 'BACHELORS',
      allergies: 'Peanuts',
    } as Partial<TalentPublicView>);
    expect(Object.keys(stored)).not.toEqual(expect.arrayContaining(['bloodType']));
    const everything = {
      ...stored,
      displayName: 'Other',
      bio: '',
      heightCm: '',
      weightKg: '',
      shoeSizeEu: '',
      scars: '',
      skinTone: 'FAIR' as const,
      hasTattoo: true,
      tattooLocation: 'Arm',
      isUnionMember: true,
      fears: ['ماء' as const],
      lookChanges: ['قص الشعر' as const],
      languages: ['French'],
    };
    const patch = profileEditPatch(stored, everything, CONTEXT);
    for (const key of ['bloodType', 'maritalStatus', 'educationLevel', 'allergies']) {
      expect(patch).not.toHaveProperty(key);
    }
  });
});
