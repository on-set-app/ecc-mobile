import type { ProfileEditHandler, ProfileEditTarget } from './profile-view-model';

// =============================================================================
// The owner's editors, and which profile "Edit" / "Add" opens each. Pure;
// re-exported by src/screens/talent-profile/profile-routes.ts.
// =============================================================================

export const PROFILE_EDIT_ROUTE = '/profile-edit';
/** The editor with its Gallery section open (photos, showreel, digitals, natural photos). */
export const PROFILE_GALLERY_ROUTE = { pathname: '/profile-edit', params: { section: 'gallery' } } as const;
export const PROFILE_HUB_ROUTE = '/profile-complete';
/** The talent profile phase's editors (M3), modal sheets over the profile. */
export const PROFILE_WORK_TYPES_ROUTE = '/profile-work-types';
export const PROFILE_PLAYING_AGE_ROUTE = '/profile-playing-age';
export const PROFILE_TRAINING_ROUTE = '/profile-training';
export const PROFILE_BRANDS_ROUTE = '/profile-brands';
export const PROFILE_NOT_OPEN_TO_ROUTE = '/profile-not-open-to';
export const PROFILE_MEASUREMENTS_ROUTE = '/profile-measurements';
export const PROFILE_INTRO_VIDEO_ROUTE = '/profile-intro-video';
/** Work status, available-from day and travel (UX phase B3a). */
export const PROFILE_AVAILABILITY_ROUTE = '/profile-availability';

export type ProfileEditRoute = string | typeof PROFILE_GALLERY_ROUTE;

/**
 * Where each owner "Edit" / "Add" of the profile goes: the editor that
 * really changes that field.
 *   - gallery: the showreel (set as showreel), digitals and natural photos;
 *   - profile editor: credits (external work) and height;
 *   - hub: look changes, clothing and shoe size;
 *   - their own sheets: work types (with the model kinds), intro video,
 *     playing age, training, recent brands, not open to, measurements,
 *     availability (status, available-from day, travel).
 */
export const PROFILE_EDIT_TARGET_ROUTES: Readonly<Record<ProfileEditTarget, ProfileEditRoute>> = {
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
};

/** The owner's edit handler: opens a target's editor. */
export function profileEditHandler(open: (route: ProfileEditRoute) => void): ProfileEditHandler {
  return (target) => () => open(PROFILE_EDIT_TARGET_ROUTES[target]);
}
