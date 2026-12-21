import {
  PROFILE_EDIT_ROUTE,
  PROFILE_EDIT_TARGET_ROUTES,
  PROFILE_GALLERY_ROUTE,
  PROFILE_HUB_ROUTE,
  profileEditHandler,
  type ProfileEditRoute,
} from './profile-edit-routes';
import { ProfileEditTargets, type ProfileEditTarget } from './profile-view-model';

// Fields whose editor M3 builds: no button and no tappable hint until then.
const NO_EDITOR_YET: readonly ProfileEditTarget[] = [
  'introVideo',
  'naturalPhotos',
  'playingAge',
  'training',
  'recentBrands',
  'notOpenTo',
  'measurements',
];

describe('the owner\'s edit targets', () => {
  test('every target has an entry', () => {
    expect(Object.keys(PROFILE_EDIT_TARGET_ROUTES).sort()).toEqual(Object.values(ProfileEditTargets).sort());
  });

  test('only editors that really change the field', () => {
    expect(PROFILE_EDIT_TARGET_ROUTES).toEqual({
      introVideo: null,
      showreel: PROFILE_GALLERY_ROUTE,
      naturalPhotos: null,
      digitals: PROFILE_GALLERY_ROUTE,
      playingAge: null,
      training: null,
      credits: PROFILE_EDIT_ROUTE,
      workTypes: PROFILE_EDIT_ROUTE,
      height: PROFILE_EDIT_ROUTE,
      lookChanges: PROFILE_HUB_ROUTE,
      recentBrands: null,
      notOpenTo: null,
      sizes: PROFILE_HUB_ROUTE,
      measurements: null,
    });
  });

  test.each(NO_EDITOR_YET)('%s has no editor yet: the handler gives undefined', (target) => {
    const open = jest.fn();
    expect(profileEditHandler(open)(target)).toBeUndefined();
    expect(open).not.toHaveBeenCalled();
  });

  test('every other target opens its route when pressed', () => {
    const opened: ProfileEditRoute[] = [];
    const edit = profileEditHandler((route) => opened.push(route));
    const withEditor = Object.values(ProfileEditTargets).filter((target) => !NO_EDITOR_YET.includes(target));
    for (const target of withEditor) {
      const press = edit(target);
      expect(press).toBeInstanceOf(Function);
      press?.();
      expect(opened.at(-1)).toBe(PROFILE_EDIT_TARGET_ROUTES[target]);
    }
    expect(opened).toHaveLength(withEditor.length);
  });
});
