// =============================================================================
// Where the owner's profile sends each "Edit", "Add" and manage row. The
// profile editor holds the gallery (photos, showreel, digitals, natural
// photos), name, height, languages, bio, skills, dialects and external work;
// the complete-profile hub holds the look and sizes answers (look changes,
// build, clothing and shoe size, passport); work types, the intro video,
// playing age, training, recent brands, not open to, the measurements and
// availability (status, available-from day, travel) each have their own
// sheet.
// =============================================================================

// The editors and the owner's edit-target map live in src/lib (pure, tested).
export {
  PROFILE_AVAILABILITY_ROUTE,
  PROFILE_EDIT_ROUTE,
  PROFILE_EDIT_TARGET_ROUTES,
  PROFILE_GALLERY_ROUTE,
  PROFILE_HUB_ROUTE,
  PROFILE_WORK_TYPES_ROUTE,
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
