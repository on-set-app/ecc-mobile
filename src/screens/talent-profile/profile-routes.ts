// =============================================================================
// Where the owner's profile sends each "Edit", "Add" and manage row: the
// EXISTING editors. The profile editor holds the gallery (photos, showreel,
// digitals), name, height, languages, bio, work types, skills, dialects and
// external work; the complete-profile hub holds the look, sizes and travel
// answers (look changes, clothing and shoe size, travel readiness, passport).
// =============================================================================

// The editors and the owner's edit-target map live in src/lib (pure, tested).
export {
  PROFILE_EDIT_ROUTE,
  PROFILE_EDIT_TARGET_ROUTES,
  PROFILE_GALLERY_ROUTE,
  PROFILE_HUB_ROUTE,
  profileEditHandler,
  type ProfileEditRoute,
} from '@/src/lib/profile-edit-routes';

export const SETTINGS_ROUTE = '/settings';
export const TRUST_CHECKS_ROUTE = '/trust-checks';
export const TALENT_PROFILE_ROUTE = '/profiles/talent/[id]';
export const TALENT_CREDITS_ROUTE = '/profiles/talent/[id]/credits';

/** Query flag on the talent profile route: the owner's producer-view preview. */
export const PREVIEW_PARAM = 'preview';
export const PREVIEW_ON = '1';
