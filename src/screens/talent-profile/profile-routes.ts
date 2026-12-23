// =============================================================================
// Where the owner's profile sends each "Edit", "Add" and manage row: Edit
// profile's pages (Photos & video, Basics, About & links, Skills &
// languages, Look & sizes, Work & experience, Availability & travel) and
// the editors they open (src/lib/profile-edit-pages.ts).
// =============================================================================

// The editors and the owner's edit-target map live in src/lib (pure, tested).
export {
  PROFILE_AVAILABILITY_ROUTE,
  PROFILE_EDIT_ROUTE,
  PROFILE_EDIT_TARGET_ROUTES,
  PROFILE_GALLERY_ROUTE,
  PROFILE_WORK_TYPES_ROUTE,
  profileEditHandler,
  type ProfileEditRoute,
} from '@/src/lib/profile-edit-routes';

export const SETTINGS_ROUTE = '/settings';
export const TALENT_PROFILE_ROUTE = '/profiles/talent/[id]';
export const TALENT_CREDITS_ROUTE = '/profiles/talent/[id]/credits';

/** Query flag on the talent profile route: the owner's producer-view preview. */
export const PREVIEW_PARAM = 'preview';
export const PREVIEW_ON = '1';
