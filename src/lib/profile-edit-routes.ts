import type { ProfileEditHandler, ProfileEditTarget } from './profile-view-model';

// =============================================================================
// The owner's editors, and which profile "Edit" / "Add" may open them. Pure;
// re-exported by src/screens/talent-profile/profile-routes.ts.
// =============================================================================

export const PROFILE_EDIT_ROUTE = '/profile-edit';
/** The editor with its Gallery section open (photos, showreel, digitals). */
export const PROFILE_GALLERY_ROUTE = { pathname: '/profile-edit', params: { section: 'gallery' } } as const;
export const PROFILE_HUB_ROUTE = '/profile-complete';

export type ProfileEditRoute = string | typeof PROFILE_GALLERY_ROUTE;

/**
 * Where each owner "Edit" / "Add" of the profile goes: only an editor that
 * really changes that field. null = no editor yet (the talent profile
 * phase's own editors come with M3, which only flips a route here):
 *   - gallery: the showreel (set as showreel) and digitals (a typed slot);
 *   - profile editor: credits (external work), work types incl. the model
 *     kinds, height;
 *   - hub: look changes, clothing and shoe size.
 */
export const PROFILE_EDIT_TARGET_ROUTES: Readonly<Record<ProfileEditTarget, ProfileEditRoute | null>> = {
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
};

/** The owner's edit handler: opens a target's editor, none for a null route. */
export function profileEditHandler(open: (route: ProfileEditRoute) => void): ProfileEditHandler {
  return (target) => {
    const route = PROFILE_EDIT_TARGET_ROUTES[target];
    return route === null ? undefined : () => open(route);
  };
}
