import { UpdateTalentProfileInput, type TalentPublicView } from '../shared/dto/talent';

import {
  blockedClears,
  changedFields,
  profileEditFormOf,
  profileEditPatch,
  refreshUntouched,
  SERVER_CLEARS_BODY_STATS,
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
  openToTravel: false,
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
      edited({ heightCm: '172', languages: ['Arabic'], openToTravel: true }),
      CONTEXT,
    );
    const parsed = UpdateTalentProfileInput.safeParse(patch);
    expect(parsed.success).toBe(true);
    expect(parsed.data).toEqual({ heightCm: 172, languages: ['Arabic'], openToTravel: true });
  });
});

describe('a cleared field', () => {
  test('a cleared bio goes as null, which erases it', () => {
    const patch = profileEditPatch(opened(), edited({ bio: '   ' }), CONTEXT);
    expect(patch).toEqual({ bio: null });
    expect(UpdateTalentProfileInput.safeParse(patch).success).toBe(true);
  });

  test('the server cannot clear height or weight yet: the field says so, nothing is sent for it', () => {
    expect(SERVER_CLEARS_BODY_STATS).toBe(false);
    const form = edited({ heightCm: '', weightKg: '' });
    expect(blockedClears(opened(), form)).toEqual(['heightCm', 'weightKg']);
    expect(profileEditPatch(opened(), form, CONTEXT)).toEqual({});
  });

  test('once the server takes null, a cleared height or weight goes as null', () => {
    const form = edited({ heightCm: '', weightKg: '' });
    expect(blockedClears(opened(), form, true)).toEqual([]);
    expect(profileEditPatch(opened(), form, { ...CONTEXT, clearsBodyStats: true })).toEqual({
      heightCm: null,
      weightKg: null,
    });
  });

  test('a height that was never set and stays empty is not blocked', () => {
    const base = opened({ heightCm: null } as Partial<TalentPublicView>);
    expect(blockedClears(base, base)).toEqual([]);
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
