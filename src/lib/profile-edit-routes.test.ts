import {
  PROFILE_ABOUT_ROUTE,
  PROFILE_AVAILABILITY_ROUTE,
  PROFILE_BASICS_ROUTE,
  PROFILE_BRANDS_ROUTE,
  PROFILE_EDIT_ROUTE,
  PROFILE_EDIT_SECTION_ROUTES,
  PROFILE_EDIT_TARGET_ROUTES,
  PROFILE_GALLERY_ROUTE,
  PROFILE_INTRO_VIDEO_ROUTE,
  PROFILE_LOOK_DETAILS_ROUTE,
  PROFILE_LOOK_ROUTE,
  PROFILE_MEASUREMENTS_ROUTE,
  PROFILE_NOT_OPEN_TO_ROUTE,
  PROFILE_PLAYING_AGE_ROUTE,
  PROFILE_SKILLS_LANGUAGES_ROUTE,
  PROFILE_SKILLS_PICKER_LINK,
  PROFILE_SKILLS_ROUTE,
  PROFILE_SPECIALTIES_ROUTE,
  PROFILE_TRAINING_ROUTE,
  PROFILE_WORK_PREFERENCES_ROUTE,
  PROFILE_WORK_ROUTE,
  PROFILE_WORK_TYPES_ROUTE,
  MISSING_ITEM_ROUTES,
  missingItemRoute,
  profileEditHandler,
  profileEditSectionRoute,
  type ProfileEditRoute,
} from './profile-edit-routes';
import { MISSING_ITEM_KEYS } from '../shared/constants/completeness';

import { ProfileEditTargets } from './profile-view-model';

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
const screenFile = (route: string) => join(ROOT, 'app', `${route.split('?')[0].slice(1)}.tsx`);

describe('the owner\'s edit targets', () => {
  test('every target has an entry', () => {
    expect(Object.keys(PROFILE_EDIT_TARGET_ROUTES).sort()).toEqual(Object.values(ProfileEditTargets).sort());
  });

  test('each opens the page or editor that really changes it', () => {
    expect(PROFILE_EDIT_TARGET_ROUTES).toEqual({
      introVideo: PROFILE_INTRO_VIDEO_ROUTE,
      showreel: PROFILE_GALLERY_ROUTE,
      naturalPhotos: PROFILE_GALLERY_ROUTE,
      digitals: PROFILE_GALLERY_ROUTE,
      playingAge: PROFILE_PLAYING_AGE_ROUTE,
      training: PROFILE_TRAINING_ROUTE,
      credits: PROFILE_WORK_ROUTE,
      workTypes: PROFILE_WORK_TYPES_ROUTE,
      height: PROFILE_LOOK_ROUTE,
      lookChanges: PROFILE_LOOK_ROUTE,
      recentBrands: PROFILE_BRANDS_ROUTE,
      notOpenTo: PROFILE_NOT_OPEN_TO_ROUTE,
      sizes: PROFILE_LOOK_ROUTE,
      measurements: PROFILE_MEASUREMENTS_ROUTE,
      availability: PROFILE_AVAILABILITY_ROUTE,
    });
  });

  test('every target opens its route when pressed: no dead ends', () => {
    const opened: ProfileEditRoute[] = [];
    const edit = profileEditHandler((route) => opened.push(route));
    for (const target of Object.values(ProfileEditTargets)) {
      const press = edit(target);
      expect(press).toBeInstanceOf(Function);
      press?.();
      expect(opened.at(-1)).toBe(PROFILE_EDIT_TARGET_ROUTES[target]);
    }
    expect(opened).toHaveLength(Object.values(ProfileEditTargets).length);
  });

  test.each(Object.entries(PROFILE_EDIT_TARGET_ROUTES))('%s: its route has a screen file', (_target, route) => {
    expect(existsSync(screenFile(route))).toBe(true);
  });

  test('the pages and editors are pushed pages in the root stack', () => {
    const layout = readFileSync(join(ROOT, 'app', '_layout.tsx'), 'utf8');
    for (const route of [
      PROFILE_EDIT_ROUTE,
      PROFILE_BASICS_ROUTE,
      PROFILE_ABOUT_ROUTE,
      PROFILE_SKILLS_LANGUAGES_ROUTE,
      PROFILE_LOOK_ROUTE,
      PROFILE_WORK_ROUTE,
      PROFILE_WORK_TYPES_ROUTE,
      PROFILE_PLAYING_AGE_ROUTE,
      PROFILE_TRAINING_ROUTE,
      PROFILE_BRANDS_ROUTE,
      PROFILE_NOT_OPEN_TO_ROUTE,
      PROFILE_MEASUREMENTS_ROUTE,
      PROFILE_INTRO_VIDEO_ROUTE,
      PROFILE_AVAILABILITY_ROUTE,
      PROFILE_LOOK_DETAILS_ROUTE,
      PROFILE_WORK_PREFERENCES_ROUTE,
      PROFILE_SPECIALTIES_ROUTE,
      PROFILE_GALLERY_ROUTE,
      PROFILE_SKILLS_ROUTE,
    ]) {
      expect(layout).toMatch(
        new RegExp(`<Stack\\.Screen name="${route.slice(1)}" options=\\{\\{ animation: forwardAnimation \\}\\}`),
      );
    }
  });
});

describe('the profile reminders (missing items)', () => {
  test('every missing item has a page', () => {
    expect(Object.keys(MISSING_ITEM_ROUTES).sort()).toEqual([...MISSING_ITEM_KEYS].sort());
  });

  test('each opens the page that adds it', () => {
    for (const key of ['headshot', 'full_body', 'profile_shot', 'three_quarter', 'digitals', 'primary_photo', 'showreel']) {
      expect(missingItemRoute(key)).toBe(PROFILE_GALLERY_ROUTE);
    }
    expect(missingItemRoute('skills')).toBe(`${PROFILE_SKILLS_LANGUAGES_ROUTE}?open=skills`);
    expect(missingItemRoute('languages')).toBe(PROFILE_SKILLS_LANGUAGES_ROUTE);
    expect(missingItemRoute('display_name')).toBe(PROFILE_BASICS_ROUTE);
    expect(missingItemRoute('height')).toBe(PROFILE_LOOK_ROUTE);
    expect(missingItemRoute('attributes')).toBe(PROFILE_LOOK_ROUTE);
    expect(missingItemRoute('bio')).toBe(PROFILE_ABOUT_ROUTE);
    expect(missingItemRoute('social_links')).toBe(PROFILE_ABOUT_ROUTE);
    expect(missingItemRoute('categories')).toBe(PROFILE_WORK_TYPES_ROUTE);
  });

  test('a key this build does not know opens Edit profile, never the retired page', () => {
    expect(missingItemRoute('new_item')).toBe(PROFILE_EDIT_ROUTE);
    expect(missingItemRoute(undefined)).toBe(PROFILE_EDIT_ROUTE);
    expect(missingItemRoute('toString')).toBe(PROFILE_EDIT_ROUTE);
    expect(Object.values(MISSING_ITEM_ROUTES)).not.toContain('/profile-complete');
  });

  test.each(Object.entries(MISSING_ITEM_ROUTES))('%s: its route has a screen file', (_key, route) => {
    expect(existsSync(screenFile(route))).toBe(true);
  });
});

describe('?section= on Edit profile', () => {
  test('the older values keep landing where they did', () => {
    expect(profileEditSectionRoute('skills')).toBe(PROFILE_SKILLS_PICKER_LINK);
    expect(profileEditSectionRoute('identity')).toBe(PROFILE_BASICS_ROUTE);
    expect(profileEditSectionRoute('gallery')).toBe(PROFILE_GALLERY_ROUTE);
  });

  test('each page has its own value', () => {
    expect(profileEditSectionRoute('media')).toBe(PROFILE_GALLERY_ROUTE);
    expect(profileEditSectionRoute('basics')).toBe(PROFILE_BASICS_ROUTE);
    expect(profileEditSectionRoute('about')).toBe(PROFILE_ABOUT_ROUTE);
    expect(profileEditSectionRoute('skills-languages')).toBe(PROFILE_SKILLS_LANGUAGES_ROUTE);
    expect(profileEditSectionRoute('look')).toBe(PROFILE_LOOK_ROUTE);
    expect(profileEditSectionRoute('work')).toBe(PROFILE_WORK_ROUTE);
    expect(profileEditSectionRoute('availability')).toBe(PROFILE_AVAILABILITY_ROUTE);
  });

  test('anything else just opens the list', () => {
    expect(profileEditSectionRoute(undefined)).toBeNull();
    expect(profileEditSectionRoute('nope')).toBeNull();
    expect(profileEditSectionRoute(['skills'])).toBeNull();
    expect(profileEditSectionRoute('toString')).toBeNull();
  });

  test.each(Object.entries(PROFILE_EDIT_SECTION_ROUTES))('%s: its page has a screen file', (_value, route) => {
    expect(existsSync(screenFile(route))).toBe(true);
  });

  test('the list pushes the page over itself, once', () => {
    const screen = readFileSync(join(ROOT, 'app', 'profile-edit.tsx'), 'utf8');
    expect(screen).toContain('profileEditSectionRoute(section)');
    expect(screen).toMatch(/openedSection\.current = true;[\s\S]*router\.push\(route as never\)/);
  });

  test('Skills & languages opens the Skills page for ?open=skills', () => {
    const screen = readFileSync(join(ROOT, 'src/screens/profile-edit/pages/SkillsLanguagesPage.tsx'), 'utf8');
    expect(screen).toContain("open !== 'skills'");
    expect(screen).toContain('router.push(PROFILE_SKILLS_ROUTE as never)');
  });
});

describe('the entry point', () => {
  test('My profile opens Edit profile directly; Settings keeps a link', () => {
    const me = readFileSync(join(ROOT, 'app', '(tabs)', 'me', 'index.tsx'), 'utf8');
    expect(me).toContain('onEditProfile={() => router.push(PROFILE_EDIT_ROUTE as never)}');
    const settings = readFileSync(join(ROOT, 'app', 'settings.tsx'), 'utf8');
    expect(settings).toContain("'/profile-edit'");
  });
});
