import type { MissingItemKey } from '../shared/constants/completeness';

import type { ProfileEditHandler, ProfileEditTarget } from './profile-view-model';

// =============================================================================
// The owner's editors, and which profile "Edit" / "Add" opens each. Pure;
// re-exported by src/screens/talent-profile/profile-routes.ts.
//
// Edit profile (/profile-edit) is a list: the photo, what is still missing,
// and seven rows, each opening its own page with its own Save
// (src/lib/profile-edit-pages.ts):
//   Photos & video        Manage media (/profile-media)
//   Basics                /profile-basics
//   About & links         /profile-about
//   Skills & languages    /profile-skills-languages (the Skills page over it)
//   Look & sizes          /profile-look
//   Work & experience     /profile-work
//   Availability & travel /profile-availability
// The older editors (work types, playing age, training, …) open from the
// page they belong to.
// =============================================================================

export const PROFILE_EDIT_ROUTE = '/profile-edit';
/** Manage media: photos, digitals, natural photos, the intro video, the showreel and the voice sample. */
export const PROFILE_GALLERY_ROUTE = '/profile-media';
export const PROFILE_BASICS_ROUTE = '/profile-basics';
export const PROFILE_ABOUT_ROUTE = '/profile-about';
export const PROFILE_SKILLS_LANGUAGES_ROUTE = '/profile-skills-languages';
export const PROFILE_LOOK_ROUTE = '/profile-look';
export const PROFILE_WORK_ROUTE = '/profile-work';
/** Work status, available-from day, travel and passport (Availability & travel). */
export const PROFILE_AVAILABILITY_ROUTE = '/profile-availability';
/** The talent's skills, picked on their own page pushed from Skills & languages. */
export const PROFILE_SKILLS_ROUTE = '/profile-skills';
/** The talent profile phase's editors (M3), pages pushed from their Edit profile page. */
export const PROFILE_WORK_TYPES_ROUTE = '/profile-work-types';
export const PROFILE_PLAYING_AGE_ROUTE = '/profile-playing-age';
export const PROFILE_TRAINING_ROUTE = '/profile-training';
export const PROFILE_BRANDS_ROUTE = '/profile-brands';
export const PROFILE_NOT_OPEN_TO_ROUTE = '/profile-not-open-to';
export const PROFILE_MEASUREMENTS_ROUTE = '/profile-measurements';
export const PROFILE_INTRO_VIDEO_ROUTE = '/profile-intro-video';
/** The design profile fields (UX phase B9): nationality and facial hair. */
export const PROFILE_LOOK_DETAILS_ROUTE = '/profile-look-details';
/** Remote work and schedule (B9). */
export const PROFILE_WORK_PREFERENCES_ROUTE = '/profile-work-preferences';
/** Experience levels, specializations and preferences, per profile tab (B9). */
export const PROFILE_SPECIALTIES_ROUTE = '/profile-specialties';

export type ProfileEditRoute = string;

/** Skills & languages, with the Skills page opened over it once it loads. */
export const PROFILE_SKILLS_PICKER_LINK = `${PROFILE_SKILLS_LANGUAGES_ROUTE}?open=skills`;

/**
 * Where each owner "Edit" / "Add" of the profile goes: the page or editor
 * that really changes that field.
 */
export const PROFILE_EDIT_TARGET_ROUTES: Readonly<Record<ProfileEditTarget, ProfileEditRoute>> = {
  introVideo: PROFILE_INTRO_VIDEO_ROUTE,
  showreel: PROFILE_GALLERY_ROUTE,
  naturalPhotos: PROFILE_GALLERY_ROUTE,
  digitals: PROFILE_GALLERY_ROUTE,
  playingAge: PROFILE_PLAYING_AGE_ROUTE,
  training: PROFILE_TRAINING_ROUTE,
  credits: PROFILE_WORK_ROUTE,
  workTypes: PROFILE_WORK_TYPES_ROUTE,
  height: PROFILE_LOOK_ROUTE,
  lookChanges: PROFILE_LOOK_ROUTE,
  recentBrands: PROFILE_BRANDS_ROUTE,
  notOpenTo: PROFILE_NOT_OPEN_TO_ROUTE,
  sizes: PROFILE_LOOK_ROUTE,
  measurements: PROFILE_MEASUREMENTS_ROUTE,
  availability: PROFILE_AVAILABILITY_ROUTE,
};

/**
 * `?section=` on Edit profile: a link (a reminder, a notice, an older
 * build's link) that lands on one page. The list opens and the page is
 * pushed over it, so Back from the page is the list.
 *   - the page keys: media, basics, about, skills-languages, look, work,
 *     availability;
 *   - the older values, still sent: `skills` (the Skills page, over Skills
 *     & languages), `identity` (name, gender, governorate: Basics) and
 *     `gallery` (Manage media).
 */
export const PROFILE_EDIT_SECTION_ROUTES: Readonly<Record<string, string>> = {
  media: PROFILE_GALLERY_ROUTE,
  basics: PROFILE_BASICS_ROUTE,
  about: PROFILE_ABOUT_ROUTE,
  'skills-languages': PROFILE_SKILLS_LANGUAGES_ROUTE,
  look: PROFILE_LOOK_ROUTE,
  work: PROFILE_WORK_ROUTE,
  availability: PROFILE_AVAILABILITY_ROUTE,
  // Older values.
  skills: PROFILE_SKILLS_PICKER_LINK,
  identity: PROFILE_BASICS_ROUTE,
  gallery: PROFILE_GALLERY_ROUTE,
};

/** The page a `?section=` value opens, or null (none, or one this build does not know). */
export function profileEditSectionRoute(raw: unknown): string | null {
  if (typeof raw !== 'string' || !Object.hasOwn(PROFILE_EDIT_SECTION_ROUTES, raw)) return null;
  return PROFILE_EDIT_SECTION_ROUTES[raw];
}

/**
 * Where a "complete your profile" reminder for each missing item (the
 * server's completeness keys) goes: the page that adds it, never a page
 * that cannot.
 *   - Manage media: the photo slots, digitals, the cover and the showreel;
 *   - Skills & languages: skills (with the Skills page open) and languages;
 *   - Basics: the name;
 *   - Look & sizes: height and the appearance details;
 *   - About & links: bio and social links;
 *   - Work types: categories.
 */
export const MISSING_ITEM_ROUTES: Readonly<Record<MissingItemKey, string>> = {
  headshot: PROFILE_GALLERY_ROUTE,
  full_body: PROFILE_GALLERY_ROUTE,
  profile_shot: PROFILE_GALLERY_ROUTE,
  three_quarter: PROFILE_GALLERY_ROUTE,
  digitals: PROFILE_GALLERY_ROUTE,
  primary_photo: PROFILE_GALLERY_ROUTE,
  showreel: PROFILE_GALLERY_ROUTE,
  skills: PROFILE_SKILLS_PICKER_LINK,
  languages: PROFILE_SKILLS_LANGUAGES_ROUTE,
  display_name: PROFILE_BASICS_ROUTE,
  height: PROFILE_LOOK_ROUTE,
  attributes: PROFILE_LOOK_ROUTE,
  bio: PROFILE_ABOUT_ROUTE,
  social_links: PROFILE_ABOUT_ROUTE,
  categories: PROFILE_WORK_TYPES_ROUTE,
};

/** The page for a missing item; a key this build does not know: Edit profile. */
export function missingItemRoute(key: string | undefined): string {
  if (key !== undefined && Object.hasOwn(MISSING_ITEM_ROUTES, key)) {
    return MISSING_ITEM_ROUTES[key as MissingItemKey];
  }
  return PROFILE_EDIT_ROUTE;
}

/** The owner's edit handler: opens a target's editor. */
export function profileEditHandler(open: (route: ProfileEditRoute) => void): ProfileEditHandler {
  return (target) => () => open(PROFILE_EDIT_TARGET_ROUTES[target]);
}
