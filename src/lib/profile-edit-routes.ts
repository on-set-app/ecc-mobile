import type { ProfileEditHandler, ProfileEditTarget } from './profile-view-model';

// =============================================================================
// The owner's editors, and which profile "Edit" / "Add" opens each. Pure;
// re-exported by src/screens/talent-profile/profile-routes.ts.
// =============================================================================

export const PROFILE_EDIT_ROUTE = '/profile-edit';
/** Manage media: photos, digitals, natural photos, the showreel and the voice sample. */
export const PROFILE_GALLERY_ROUTE = '/profile-media';
/** The talent's skills, picked on their own page pushed from Edit profile. */
export const PROFILE_SKILLS_ROUTE = '/profile-skills';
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
/** The design profile fields (UX phase B9): nationality and facial hair. */
export const PROFILE_LOOK_DETAILS_ROUTE = '/profile-look-details';
/** Remote work and schedule (B9). */
export const PROFILE_WORK_PREFERENCES_ROUTE = '/profile-work-preferences';
/** Experience levels, specializations and preferences, per profile tab (B9). */
export const PROFILE_SPECIALTIES_ROUTE = '/profile-specialties';

export type ProfileEditRoute = string;

/**
 * Where each owner "Edit" / "Add" of the profile goes: the editor that
 * really changes that field.
 *   - Manage media: the showreel (set as showreel), digitals and natural photos;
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

/**
 * The editors listed under Profile / account's "More profile details", in
 * the profile's order. The profile page has no edit links, so this is the
 * way into each. `phase`: only on a server that knows the talent profile
 * phase (it would refuse the field otherwise). `designFields`: only on a
 * server that knows the design profile fields (B9, knowsDesignFields).
 */
export const PROFILE_DETAIL_EDITORS: readonly {
  readonly key: string;
  readonly titleKey: string;
  readonly route: string;
  readonly phase: boolean;
  readonly designFields?: true;
}[] = [
  { key: 'workTypes', titleKey: 'profile.manage.workTypes', route: PROFILE_WORK_TYPES_ROUTE, phase: false },
  { key: 'introVideo', titleKey: 'profile.book.introVideo', route: PROFILE_INTRO_VIDEO_ROUTE, phase: true },
  { key: 'availability', titleKey: 'profile.book.availability', route: PROFILE_AVAILABILITY_ROUTE, phase: true },
  {
    key: 'workPreferences',
    titleKey: 'profileFields.editors.work.title',
    route: PROFILE_WORK_PREFERENCES_ROUTE,
    phase: false,
    designFields: true,
  },
  { key: 'look', titleKey: 'profile.manage.look', route: PROFILE_HUB_ROUTE, phase: false },
  {
    key: 'lookDetails',
    titleKey: 'profileFields.editors.look.title',
    route: PROFILE_LOOK_DETAILS_ROUTE,
    phase: false,
    designFields: true,
  },
  { key: 'measurements', titleKey: 'profile.sections.measurements', route: PROFILE_MEASUREMENTS_ROUTE, phase: true },
  { key: 'playingAge', titleKey: 'profile.stats.playingAge', route: PROFILE_PLAYING_AGE_ROUTE, phase: true },
  { key: 'training', titleKey: 'profile.sections.training', route: PROFILE_TRAINING_ROUTE, phase: true },
  { key: 'recentBrands', titleKey: 'profile.sections.recentBrands', route: PROFILE_BRANDS_ROUTE, phase: true },
  { key: 'notOpenTo', titleKey: 'profile.sections.notOpenTo', route: PROFILE_NOT_OPEN_TO_ROUTE, phase: true },
  {
    key: 'specialties',
    titleKey: 'profileFields.editors.specialties.title',
    route: PROFILE_SPECIALTIES_ROUTE,
    phase: false,
    designFields: true,
  },
];

/** The editors Profile / account lists for this server (see PROFILE_DETAIL_EDITORS). */
export function offeredDetailEditors(server: { readonly phase: boolean; readonly designFields: boolean }) {
  return PROFILE_DETAIL_EDITORS.filter(
    (editor) => (server.phase || !editor.phase) && (server.designFields || editor.designFields !== true),
  );
}
