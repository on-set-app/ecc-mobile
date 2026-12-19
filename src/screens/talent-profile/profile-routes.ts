import type { ProfileEditTarget } from '@/src/lib/profile-view-model';

// =============================================================================
// Where the owner's profile sends each "Edit", "Add" and manage row: the
// EXISTING editors. The profile editor holds the gallery (photos, showreel,
// digitals), name, height, languages, bio, work types, skills, dialects and
// external work; the complete-profile hub holds the look, sizes and travel
// answers (look changes, clothing and shoe size, travel readiness, passport).
// =============================================================================

export const PROFILE_EDIT_ROUTE = '/profile-edit';
/** The editor with its Gallery section open (photos, showreel, digitals). */
export const PROFILE_GALLERY_ROUTE = { pathname: '/profile-edit', params: { section: 'gallery' } } as const;
export const PROFILE_HUB_ROUTE = '/profile-complete';
export const SETTINGS_ROUTE = '/settings';
export const TRUST_CHECKS_ROUTE = '/trust-checks';
export const TALENT_PROFILE_ROUTE = '/profiles/talent/[id]';
export const TALENT_CREDITS_ROUTE = '/profiles/talent/[id]/credits';

/** Query flag on the talent profile route: the owner's producer-view preview. */
export const PREVIEW_PARAM = 'preview';
export const PREVIEW_ON = '1';

/**
 * Where each owner "Edit" / "Add" of the profile goes (the screen passes
 * this to the profile as its `onEdit`). The talent profile phase's own
 * editors (playing age, training, recent brands, not open to, chest / waist
 * / hips, the intro video and the photo shot types) come with M3; until
 * then each opens the existing editor that holds its neighbours: the
 * gallery for photos and videos, the complete-profile hub for the look and
 * sizes answers, the profile editor for the rest. M3 changes a route here,
 * not the profile.
 */
export const PROFILE_EDIT_TARGET_ROUTES: Readonly<
  Record<ProfileEditTarget, string | typeof PROFILE_GALLERY_ROUTE>
> = {
  introVideo: PROFILE_GALLERY_ROUTE,
  showreel: PROFILE_GALLERY_ROUTE,
  naturalPhotos: PROFILE_GALLERY_ROUTE,
  digitals: PROFILE_GALLERY_ROUTE,
  playingAge: PROFILE_EDIT_ROUTE,
  training: PROFILE_EDIT_ROUTE,
  credits: PROFILE_EDIT_ROUTE,
  workTypes: PROFILE_EDIT_ROUTE,
  height: PROFILE_EDIT_ROUTE,
  lookChanges: PROFILE_HUB_ROUTE,
  recentBrands: PROFILE_HUB_ROUTE,
  notOpenTo: PROFILE_HUB_ROUTE,
  sizes: PROFILE_HUB_ROUTE,
  measurements: PROFILE_HUB_ROUTE,
};
