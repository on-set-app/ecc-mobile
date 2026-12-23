import {
  PROFILE_AVAILABILITY_ROUTE,
  PROFILE_BRANDS_ROUTE,
  PROFILE_DETAIL_EDITORS,
  PROFILE_EDIT_ROUTE,
  PROFILE_EDIT_TARGET_ROUTES,
  PROFILE_GALLERY_ROUTE,
  PROFILE_SKILLS_ROUTE,
  PROFILE_HUB_ROUTE,
  PROFILE_INTRO_VIDEO_ROUTE,
  PROFILE_LOOK_DETAILS_ROUTE,
  PROFILE_MEASUREMENTS_ROUTE,
  PROFILE_NOT_OPEN_TO_ROUTE,
  PROFILE_PLAYING_AGE_ROUTE,
  PROFILE_SPECIALTIES_ROUTE,
  PROFILE_TRAINING_ROUTE,
  PROFILE_WORK_PREFERENCES_ROUTE,
  PROFILE_WORK_TYPES_ROUTE,
  MISSING_ITEM_ROUTES,
  missingItemRoute,
  offeredDetailEditors,
  profileEditSectionOf,
  profileEditHandler,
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

describe('the owner\'s edit targets', () => {
  test('every target has an entry', () => {
    expect(Object.keys(PROFILE_EDIT_TARGET_ROUTES).sort()).toEqual(Object.values(ProfileEditTargets).sort());
  });

  test('each opens the editor that really changes it', () => {
    expect(PROFILE_EDIT_TARGET_ROUTES).toEqual({
      introVideo: PROFILE_INTRO_VIDEO_ROUTE,
      showreel: PROFILE_GALLERY_ROUTE,
      naturalPhotos: PROFILE_GALLERY_ROUTE,
      digitals: PROFILE_GALLERY_ROUTE,
      playingAge: PROFILE_PLAYING_AGE_ROUTE,
      training: PROFILE_TRAINING_ROUTE,
      credits: PROFILE_EDIT_ROUTE,
      workTypes: PROFILE_WORK_TYPES_ROUTE,
      height: PROFILE_EDIT_ROUTE,
      lookChanges: PROFILE_HUB_ROUTE,
      recentBrands: PROFILE_BRANDS_ROUTE,
      notOpenTo: PROFILE_NOT_OPEN_TO_ROUTE,
      sizes: PROFILE_HUB_ROUTE,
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

  test('Profile / account lists an editor for each detail, each with a screen file', () => {
    expect(PROFILE_DETAIL_EDITORS.map((editor) => editor.route)).toEqual([
      PROFILE_WORK_TYPES_ROUTE,
      PROFILE_INTRO_VIDEO_ROUTE,
      PROFILE_AVAILABILITY_ROUTE,
      PROFILE_WORK_PREFERENCES_ROUTE,
      PROFILE_HUB_ROUTE,
      PROFILE_LOOK_DETAILS_ROUTE,
      PROFILE_MEASUREMENTS_ROUTE,
      PROFILE_PLAYING_AGE_ROUTE,
      PROFILE_TRAINING_ROUTE,
      PROFILE_BRANDS_ROUTE,
      PROFILE_NOT_OPEN_TO_ROUTE,
      PROFILE_SPECIALTIES_ROUTE,
    ]);
    for (const editor of PROFILE_DETAIL_EDITORS) {
      expect(existsSync(join(ROOT, 'app', `${editor.route.slice(1)}.tsx`))).toBe(true);
    }
  });

  test.each(Object.entries(PROFILE_EDIT_TARGET_ROUTES))('%s: its route has a screen file', (_target, route) => {
    const name = route.slice(1);
    expect(existsSync(join(ROOT, 'app', `${name}.tsx`))).toBe(true);
  });

  test('the editors are pushed pages in the root stack', () => {
    const layout = readFileSync(join(ROOT, 'app', '_layout.tsx'), 'utf8');
    for (const route of [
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

  test('the design field editors are listed only for a server that knows the fields (B9)', () => {
    const routes = (phase: boolean, designFields: boolean) =>
      offeredDetailEditors({ phase, designFields }).map((editor) => editor.route);
    const design = [PROFILE_WORK_PREFERENCES_ROUTE, PROFILE_LOOK_DETAILS_ROUTE, PROFILE_SPECIALTIES_ROUTE];
    for (const route of design) {
      expect(routes(true, false)).not.toContain(route);
      expect(routes(false, false)).not.toContain(route);
      expect(routes(true, true)).toContain(route);
      expect(routes(false, true)).toContain(route);
    }
    // The phase rule is unchanged.
    expect(routes(false, true)).not.toContain(PROFILE_MEASUREMENTS_ROUTE);
    expect(routes(true, false)).toContain(PROFILE_MEASUREMENTS_ROUTE);
  });
});

describe('the profile reminders (missing items)', () => {
  test('every missing item has an editor', () => {
    expect(Object.keys(MISSING_ITEM_ROUTES).sort()).toEqual([...MISSING_ITEM_KEYS].sort());
  });

  test('photos and the showreel open Manage media; skills, height and languages open their editor', () => {
    for (const key of ['headshot', 'full_body', 'profile_shot', 'three_quarter', 'digitals', 'primary_photo', 'showreel']) {
      expect(missingItemRoute(key)).toBe(PROFILE_GALLERY_ROUTE);
    }
    expect(missingItemRoute('skills')).toBe(`${PROFILE_EDIT_ROUTE}?section=skills`);
    expect(missingItemRoute('height')).toBe(`${PROFILE_EDIT_ROUTE}?section=identity`);
    expect(missingItemRoute('languages')).toBe(`${PROFILE_EDIT_ROUTE}?section=identity`);
    expect(missingItemRoute('categories')).toBe(PROFILE_WORK_TYPES_ROUTE);
  });

  test('only what the complete-profile hub can change goes there', () => {
    const toHub = Object.entries(MISSING_ITEM_ROUTES)
      .filter(([, route]) => route === PROFILE_HUB_ROUTE)
      .map(([key]) => key)
      .sort();
    expect(toHub).toEqual(['attributes', 'bio', 'social_links']);
    // A key this build does not know yet, or none.
    expect(missingItemRoute('new_item')).toBe(PROFILE_HUB_ROUTE);
    expect(missingItemRoute(undefined)).toBe(PROFILE_HUB_ROUTE);
    expect(missingItemRoute('toString')).toBe(PROFILE_HUB_ROUTE);
  });

  test.each(Object.entries(MISSING_ITEM_ROUTES))('%s: its route has a screen file', (_key, route) => {
    const name = route.split('?')[0].slice(1);
    expect(existsSync(join(ROOT, 'app', `${name}.tsx`))).toBe(true);
  });

  test('Edit profile reads the sections the reminders use', () => {
    expect(profileEditSectionOf('skills')).toBe('skills');
    expect(profileEditSectionOf('identity')).toBe('identity');
    expect(profileEditSectionOf('gallery')).toBeNull();
    expect(profileEditSectionOf(undefined)).toBeNull();
    expect(profileEditSectionOf(['skills'])).toBeNull();
    const screen = readFileSync(join(ROOT, 'app', 'profile-edit.tsx'), 'utf8');
    expect(screen).toContain('profileEditSectionOf(section)');
    expect(screen).toContain('router.push(PROFILE_SKILLS_ROUTE as never)');
    expect(screen).toContain('initiallyOpen={section === PROFILE_EDIT_SECTIONS.identity}');
  });
});
