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
