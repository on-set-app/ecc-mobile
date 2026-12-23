import { UpdateTalentProfileInput, type TalentPublicView } from '../shared/dto/talent';
import { MISSING_ITEM_KEYS } from '../shared/constants/completeness';

import { checkAvailability, availabilityDraft } from './availability-form';
import {
  PROFILE_EDIT_SAVED_FIELDS,
  PROFILE_FIELDS_NO_LONGER_ASKED,
  profileEditFormOf,
  profileEditPatch,
  type ProfileEditForm,
} from './profile-edit-form';
import {
  PROFILE_EDIT_PAGE_KEYS,
  PROFILE_EDIT_PAGES,
  PROFILE_FIELD_HOMES,
  PROFILE_KEYS_NOT_ASKED,
  PROFILE_SUB_EDITORS,
  missingCardItems,
  offeredPageEditors,
  type ProfileUpdateKey,
} from './profile-edit-pages';
import {
  PROFILE_ABOUT_ROUTE,
  PROFILE_AVAILABILITY_ROUTE,
  PROFILE_BASICS_ROUTE,
  PROFILE_GALLERY_ROUTE,
  PROFILE_LOOK_ROUTE,
  PROFILE_SKILLS_LANGUAGES_ROUTE,
  PROFILE_SKILLS_PICKER_LINK,
  PROFILE_WORK_ROUTE,
  PROFILE_WORK_TYPES_ROUTE,
} from './profile-edit-routes';
import { BUNDLED_SKILL_LEVEL_LADDERS } from './skill-levels';

// The app's tsconfig has no Node types; Jest runs this under Node.
interface FsLike {
  existsSync(path: string): boolean;
  readFileSync(path: string, encoding: 'utf8'): string;
}
interface PathLike {
  join(...parts: string[]): string;
}
declare const __dirname: string;
declare function require(id: 'fs'): FsLike;
declare function require(id: 'path'): PathLike;
const { existsSync, readFileSync } = require('fs');
const { join } = require('path');

const ROOT = join(__dirname, '..', '..');

// Edit profile is one list with seven pages. Every field the profile update
// takes has one home; the four that are no longer asked are never sent.

const STORED = {
  displayName: 'Mona Adel',
  bio: 'Actor based in Cairo.',
  heightCm: 168,
  weightKg: 60,
  skillsDetailed: [{ skill: 'سباحة' }],
  dialects: ['EGYPTIAN'],
  governorate: 'Cairo',
  languages: ['Arabic'],
  gender: 'FEMALE',
  genderIdentity: 'FEMALE',
  primaryPhotoUrl: null,
  socialLinks: [],
  skinTone: null,
  clothingSize: null,
  shoeSizeEu: null,
  hairColor: null,
  hairTexture: null,
  hairLength: null,
  eyeColor: null,
  build: null,
  eyewear: null,
  hasTattoo: null,
  tattooLocation: null,
  hasBraces: null,
  isUnionMember: null,
  scars: null,
  fears: [],
  lookChanges: [],
  bloodType: 'A_POS',
  maritalStatus: 'SINGLE',
  educationLevel: 'DIPLOMA',
  allergies: 'Dust',
} as unknown as TalentPublicView;

/** Every field of the form changed to something the schema takes. */
const CHANGED: ProfileEditForm = {
  ...profileEditFormOf(STORED),
  displayName: 'Mona A.',
  gender: 'NON_BINARY',
  governorate: 'Giza',
  bio: 'Changed',
  socialRaw: { ...profileEditFormOf(STORED).socialRaw, INSTAGRAM: '@mona' },
  skillsDetailed: [{ skill: 'رقص' }],
  languages: ['Arabic', 'English'],
  dialects: ['SAIDI'],
  heightCm: '170',
  weightKg: '61',
  build: 'SLIM',
  skinTone: 'TAN',
  hairColor: 'BLACK',
  hairTexture: 'CURLY',
  hairLength: 'LONG',
  eyeColor: 'BROWN',
  eyewear: 'GLASSES',
  clothingSize: 'M',
  shoeSizeEu: '39',
  hasTattoo: true,
  tattooLocation: 'Arm',
  hasBraces: false,
  scars: 'Small scar',
  lookChanges: ['قص الشعر'],
  isUnionMember: true,
  fears: ['ماء'],
};

const CONTEXT = { skillIndex: new Map(), skillLevels: BUNDLED_SKILL_LEVEL_LADDERS, newValueLists: true };

describe('the seven pages', () => {
  test('in the list order, each with an icon, a title and a screen', () => {
    expect(PROFILE_EDIT_PAGES.map((p) => p.key)).toEqual([...PROFILE_EDIT_PAGE_KEYS]);
    expect(PROFILE_EDIT_PAGES.map((p) => p.titleKey)).toEqual([
      'editProfile.pages.media',
      'editProfile.pages.basics',
      'editProfile.pages.about',
      'editProfile.pages.skills',
      'editProfile.pages.look',
      'editProfile.pages.work',
      'editProfile.pages.availability',
    ]);
    for (const page of PROFILE_EDIT_PAGES) {
      expect(page.icon).toBeTruthy();
      expect(existsSync(join(ROOT, 'app', `${page.route.slice(1)}.tsx`))).toBe(true);
    }
    expect(PROFILE_EDIT_PAGES[0].route).toBe(PROFILE_GALLERY_ROUTE);
  });

  test('every form field is saved by exactly one page', () => {
    const owned = PROFILE_EDIT_PAGES.flatMap((p) => p.fields);
    expect([...owned].sort()).toEqual([...PROFILE_EDIT_SAVED_FIELDS].sort());
    expect(new Set(owned).size).toBe(owned.length);
  });

  test('every older editor is opened from one page, with a screen', () => {
    const opened = PROFILE_EDIT_PAGES.flatMap((p) => p.editors);
    expect([...opened].sort()).toEqual(Object.keys(PROFILE_SUB_EDITORS).sort());
    for (const editor of Object.values(PROFILE_SUB_EDITORS)) {
      expect(existsSync(join(ROOT, 'app', `${editor.route.slice(1)}.tsx`))).toBe(true);
    }
  });

  test('the phase and design-field editors are listed only for a server that knows them', () => {
    const keys = (page: 'work' | 'look' | 'basics' | 'availability', phase: boolean, designFields: boolean) =>
      offeredPageEditors(page, { phase, designFields }).map((e) => e.key);
    expect(keys('work', false, false)).toEqual(['workTypes']);
    expect(keys('work', true, true)).toEqual(['workTypes', 'specialties', 'training', 'recentBrands', 'notOpenTo']);
    expect(keys('look', true, false)).toEqual(['measurements']);
    expect(keys('look', false, true)).toEqual(['lookDetails']);
    expect(keys('basics', false, true)).toEqual([]);
    expect(keys('availability', true, false)).toEqual([]);
    expect(keys('availability', false, true)).toEqual(['workPreferences']);
  });
});

describe('every field has a home', () => {
  test('the four no longer asked are marked, and nothing else', () => {
    expect([...PROFILE_KEYS_NOT_ASKED].sort()).toEqual([...PROFILE_FIELDS_NO_LONGER_ASKED].sort());
  });

  test('each page sends only keys whose home is that page', () => {
    for (const page of PROFILE_EDIT_PAGES) {
      if (page.fields.length === 0) continue;
      const patch = profileEditPatch(profileEditFormOf(STORED), CHANGED, CONTEXT, page.fields);
      expect(Object.keys(patch).length).toBeGreaterThan(0);
      expect(UpdateTalentProfileInput.safeParse(patch).success).toBe(true);
      for (const key of Object.keys(patch)) {
        expect([key, PROFILE_FIELD_HOMES[key as ProfileUpdateKey]]).toEqual([key, { page: page.key, via: 'page' }]);
      }
    }
  });

  test('every key a page saves itself is sent by that page', () => {
    const sent = new Set(Object.keys(profileEditPatch(profileEditFormOf(STORED), CHANGED, CONTEXT)));
    // Availability & travel is its own editor (src/lib/availability-form.ts).
    const availability = checkAvailability(
      { status: 'LIMITED', availableFrom: null, travel: 'SELECTED_GOVERNORATES', governorates: ['Cairo'] },
      availabilityDraft({ availabilityStatus: undefined, availableFrom: null, busyUntil: null, travelReadiness: null, travelGovernorates: [] }),
      { knowsNewLists: true, knowsStatus: true },
    );
    expect(availability.ok).toBe(true);
    if (availability.ok) for (const key of Object.keys(availability.patch)) sent.add(key);
    sent.add('hasPassport'); // AvailabilityEditor adds it when changed.
    const onPages = (Object.keys(PROFILE_FIELD_HOMES) as ProfileUpdateKey[]).filter((key) => {
      const home = PROFILE_FIELD_HOMES[key];
      return 'via' in home && home.via === 'page';
    });
    // openToTravel the server derives from travelReadiness; busyUntil goes
    // to a server before B3a and availableFrom with a chosen day, which this
    // sample does not have.
    const derived = new Set(['openToTravel', 'busyUntil', 'availableFrom']);
    for (const key of onPages) {
      if (derived.has(key)) continue;
      expect([key, sent.has(key)]).toEqual([key, true]);
    }
  });

  test('blood type, marital status, education and allergies are never sent, whatever changes', () => {
    const patch = profileEditPatch(profileEditFormOf(STORED), CHANGED, CONTEXT);
    for (const key of PROFILE_FIELDS_NO_LONGER_ASKED) expect(patch).not.toHaveProperty(key);
  });

  test('no page or editor asks for them any more', () => {
    for (const file of [
      'src/screens/profile-edit/pages/LookPage.tsx',
      'src/screens/profile-edit/pages/WorkPage.tsx',
      'src/screens/profile-edit/pages/BasicsPage.tsx',
      'src/screens/profile-edit/pages/AboutPage.tsx',
      'src/screens/profile-edit/AvailabilityEditor.tsx',
    ]) {
      const source = readFileSync(join(ROOT, file), 'utf8');
      for (const key of PROFILE_FIELDS_NO_LONGER_ASKED) expect(source).not.toContain(key);
    }
  });
});

describe('the card for what is missing', () => {
  test('one row per missing item, in the server order, each opening its page', () => {
    const items = missingCardItems({ completeness: 60, missingItems: ['bio', 'skills', 'headshot', 'height'] });
    expect(items).toEqual([
      { key: 'bio', titleKey: 'profile.next.bio', route: PROFILE_ABOUT_ROUTE },
      { key: 'skills', titleKey: 'profile.next.skills', route: PROFILE_SKILLS_PICKER_LINK },
      { key: 'headshot', titleKey: 'profile.next.headshot', route: PROFILE_GALLERY_ROUTE },
      { key: 'height', titleKey: 'profile.next.height', route: PROFILE_LOOK_ROUTE },
    ]);
  });

  test('every missing item opens one of the pages or the editor that adds it', () => {
    const routes = missingCardItems({ completeness: 10, missingItems: [...MISSING_ITEM_KEYS] }).map((i) => i.route);
    expect(routes).toHaveLength(MISSING_ITEM_KEYS.length);
    const allowed = new Set([
      PROFILE_GALLERY_ROUTE,
      PROFILE_BASICS_ROUTE,
      PROFILE_ABOUT_ROUTE,
      PROFILE_SKILLS_LANGUAGES_ROUTE,
      PROFILE_SKILLS_PICKER_LINK,
      PROFILE_LOOK_ROUTE,
      PROFILE_WORK_ROUTE,
      PROFILE_WORK_TYPES_ROUTE,
      PROFILE_AVAILABILITY_ROUTE,
    ]);
    for (const route of routes) expect(allowed.has(route)).toBe(true);
  });

  test('hidden when nothing is missing or the profile is complete; unknown and repeated keys left out', () => {
    expect(missingCardItems({ completeness: 80, missingItems: [] })).toEqual([]);
    expect(missingCardItems({ completeness: 100, missingItems: ['bio'] })).toEqual([]);
    expect(missingCardItems({ completeness: 80, missingItems: ['voiceSample', 'toString'] })).toEqual([]);
    expect(missingCardItems({ completeness: 80, missingItems: ['bio', 'bio'] })).toHaveLength(1);
  });

  test('the title counts the rows, in both languages', () => {
    const en = JSON.parse(readFileSync(join(ROOT, 'src/i18n/locales/en.json'), 'utf8'));
    const ar = JSON.parse(readFileSync(join(ROOT, 'src/i18n/locales/ar.json'), 'utf8'));
    expect(en.editProfile.missing.title_other).toBe('{{count}} things left');
    for (const form of ['zero', 'one', 'two', 'few', 'many', 'other']) {
      expect(typeof ar.editProfile.missing[`title_${form}`]).toBe('string');
    }
    for (const key of MISSING_ITEM_KEYS) {
      expect(typeof en.profile.next[key]).toBe('string');
      expect(typeof ar.profile.next[key]).toBe('string');
    }
  });
});
