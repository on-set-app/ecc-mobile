// Relative imports: jest's logic project resolves no path aliases.
import type { IconSymbolName } from '../../components/ui/icon-symbol';
import { MISSING_ITEM_KEYS, type MissingItemKey } from '../shared/constants/completeness';
import type { UpdateTalentProfileInput } from '../shared/dto/talent';

import type { ProfileEditSavedField } from './profile-edit-form';
import {
  MISSING_ITEM_ROUTES,
  PROFILE_ABOUT_ROUTE,
  PROFILE_AVAILABILITY_ROUTE,
  PROFILE_BASICS_ROUTE,
  PROFILE_BRANDS_ROUTE,
  PROFILE_GALLERY_ROUTE,
  PROFILE_LOOK_DETAILS_ROUTE,
  PROFILE_LOOK_ROUTE,
  PROFILE_MEASUREMENTS_ROUTE,
  PROFILE_NOT_OPEN_TO_ROUTE,
  PROFILE_PLAYING_AGE_ROUTE,
  PROFILE_SKILLS_LANGUAGES_ROUTE,
  PROFILE_SPECIALTIES_ROUTE,
  PROFILE_TRAINING_ROUTE,
  PROFILE_WORK_PREFERENCES_ROUTE,
  PROFILE_WORK_ROUTE,
  PROFILE_WORK_TYPES_ROUTE,
} from './profile-edit-routes';

// =============================================================================
// Edit profile's seven pages, and where every profile field lives.
// -----------------------------------------------------------------------------
// The list (app/profile-edit.tsx) shows the photo, a card for what is still
// missing, and one row per page. Each page has its own Save, which sends only
// the fields changed on it (src/lib/profile-edit-form.ts). A page can also
// open older editors that already fit it (work types, playing age, …): each
// of those is a page with its own Save too.
//
// PROFILE_FIELD_HOMES names a home for every key the profile update takes,
// so a new key cannot be added without deciding where it is edited; the
// four that are no longer asked are marked as such and never sent.
// =============================================================================

export const PROFILE_EDIT_PAGE_KEYS = ['media', 'basics', 'about', 'skills', 'look', 'work', 'availability'] as const;
export type ProfileEditPageKey = (typeof PROFILE_EDIT_PAGE_KEYS)[number];

/** An older editor a page opens (its own page with its own Save). */
export const PROFILE_SUB_EDITOR_KEYS = [
  'playingAge',
  'measurements',
  'lookDetails',
  'workTypes',
  'specialties',
  'training',
  'recentBrands',
  'notOpenTo',
  'workPreferences',
] as const;
export type ProfileSubEditorKey = (typeof PROFILE_SUB_EDITOR_KEYS)[number];

export interface ProfileSubEditor {
  readonly key: ProfileSubEditorKey;
  readonly titleKey: string;
  readonly route: string;
  /** Only on a server that knows the talent profile phase (knowsProfilePhase). */
  readonly phase?: true;
  /** Only on a server that knows the design profile fields (knowsDesignFields). */
  readonly designFields?: true;
}

export interface ProfileEditPage {
  readonly key: ProfileEditPageKey;
  readonly route: string;
  readonly titleKey: string;
  readonly icon: IconSymbolName;
  /** The form fields the page itself saves (none on Manage media and Availability & travel, which have their own). */
  readonly fields: readonly ProfileEditSavedField[];
  /** The older editors it opens, in order. */
  readonly editors: readonly ProfileSubEditorKey[];
}

export const PROFILE_SUB_EDITORS: Readonly<Record<ProfileSubEditorKey, ProfileSubEditor>> = {
  playingAge: { key: 'playingAge', titleKey: 'profile.stats.playingAge', route: PROFILE_PLAYING_AGE_ROUTE, phase: true },
  measurements: {
    key: 'measurements',
    titleKey: 'profile.sections.measurements',
    route: PROFILE_MEASUREMENTS_ROUTE,
    phase: true,
  },
  lookDetails: {
    key: 'lookDetails',
    titleKey: 'profileFields.editors.look.title',
    route: PROFILE_LOOK_DETAILS_ROUTE,
    designFields: true,
  },
  workTypes: { key: 'workTypes', titleKey: 'profile.manage.workTypes', route: PROFILE_WORK_TYPES_ROUTE },
  specialties: {
    key: 'specialties',
    titleKey: 'profileFields.editors.specialties.title',
    route: PROFILE_SPECIALTIES_ROUTE,
    designFields: true,
  },
  training: { key: 'training', titleKey: 'profile.sections.training', route: PROFILE_TRAINING_ROUTE, phase: true },
  recentBrands: {
    key: 'recentBrands',
    titleKey: 'profile.sections.recentBrands',
    route: PROFILE_BRANDS_ROUTE,
    phase: true,
  },
  notOpenTo: { key: 'notOpenTo', titleKey: 'profile.sections.notOpenTo', route: PROFILE_NOT_OPEN_TO_ROUTE, phase: true },
  workPreferences: {
    key: 'workPreferences',
    titleKey: 'profileFields.editors.work.title',
    route: PROFILE_WORK_PREFERENCES_ROUTE,
    designFields: true,
  },
};

export const PROFILE_EDIT_PAGES: readonly ProfileEditPage[] = [
  {
    key: 'media',
    route: PROFILE_GALLERY_ROUTE,
    titleKey: 'editProfile.pages.media',
    icon: 'camera',
    fields: [],
    editors: [],
  },
  {
    key: 'basics',
    route: PROFILE_BASICS_ROUTE,
    titleKey: 'editProfile.pages.basics',
    icon: 'person.crop.circle',
    fields: ['displayName', 'gender', 'governorate'],
    editors: ['playingAge'],
  },
  {
    key: 'about',
    route: PROFILE_ABOUT_ROUTE,
    titleKey: 'editProfile.pages.about',
    icon: 'doc.text',
    fields: ['bio', 'socialRaw'],
    editors: [],
  },
  {
    key: 'skills',
    route: PROFILE_SKILLS_LANGUAGES_ROUTE,
    titleKey: 'editProfile.pages.skills',
    icon: 'sparkles',
    fields: ['skillsDetailed', 'languages', 'dialects'],
    editors: [],
  },
  {
    key: 'look',
    route: PROFILE_LOOK_ROUTE,
    titleKey: 'editProfile.pages.look',
    icon: 'eye',
    fields: [
      'heightCm',
      'weightKg',
      'build',
      'skinTone',
      'hairColor',
      'hairTexture',
      'hairLength',
      'eyeColor',
      'eyewear',
      'clothingSize',
      'shoeSizeEu',
      'hasTattoo',
      'tattooLocation',
      'hasBraces',
      'scars',
      'lookChanges',
    ],
    editors: ['measurements', 'lookDetails'],
  },
  {
    key: 'work',
    route: PROFILE_WORK_ROUTE,
    titleKey: 'editProfile.pages.work',
    icon: 'film',
    fields: ['isUnionMember', 'fears'],
    editors: ['workTypes', 'specialties', 'training', 'recentBrands', 'notOpenTo'],
  },
  {
    key: 'availability',
    route: PROFILE_AVAILABILITY_ROUTE,
    titleKey: 'editProfile.pages.availability',
    icon: 'calendar',
    fields: [],
    editors: ['workPreferences'],
  },
];

export function profileEditPage(key: ProfileEditPageKey): ProfileEditPage {
  const page = PROFILE_EDIT_PAGES.find((p) => p.key === key);
  if (!page) throw new Error(`Unknown Edit profile page: ${key}`);
  return page;
}

/** What the server behind the pages knows. */
export interface ProfileEditServer {
  readonly phase: boolean;
  readonly designFields: boolean;
}

/** The older editors a page lists for this server. */
export function offeredPageEditors(key: ProfileEditPageKey, server: ProfileEditServer): ProfileSubEditor[] {
  return profileEditPage(key)
    .editors.map((editor) => PROFILE_SUB_EDITORS[editor])
    .filter((editor) => (server.phase || editor.phase !== true) && (server.designFields || editor.designFields !== true));
}

// -----------------------------------------------------------------------------
// Where every field lives
// -----------------------------------------------------------------------------

export type ProfileUpdateKey = keyof UpdateTalentProfileInput;

export type ProfileFieldHome =
  /** Saved by the page itself, or by one of the editors it opens. */
  | { readonly page: ProfileEditPageKey; readonly via: 'page' | ProfileSubEditorKey }
  /** No longer asked (producers never see it): never sent, a stored answer stays. */
  | { readonly notAsked: true }
  /** Not edited on Edit profile, as before: set at sign-up, or kept by the server. */
  | { readonly notEdited: string };

const on = (page: ProfileEditPageKey, via: 'page' | ProfileSubEditorKey = 'page'): ProfileFieldHome => ({ page, via });

/** Every key the profile update takes, and its home. */
export const PROFILE_FIELD_HOMES: Readonly<Record<ProfileUpdateKey, ProfileFieldHome>> = {
  // Basics
  displayName: on('basics'),
  gender: on('basics'),
  genderIdentity: on('basics'),
  governorate: on('basics'),
  playingAgeMin: on('basics', 'playingAge'),
  playingAgeMax: on('basics', 'playingAge'),
  // About & links
  bio: on('about'),
  socialLinks: on('about'),
  // Skills & languages
  skillsDetailed: on('skills'),
  languages: on('skills'),
  dialects: on('skills'),
  // Look & sizes
  heightCm: on('look'),
  weightKg: on('look'),
  build: on('look'),
  skinTone: on('look'),
  hairColor: on('look'),
  hairTexture: on('look'),
  hairLength: on('look'),
  eyeColor: on('look'),
  eyewear: on('look'),
  clothingSize: on('look'),
  shoeSizeEu: on('look'),
  hasTattoo: on('look'),
  tattooLocation: on('look'),
  hasBraces: on('look'),
  scars: on('look'),
  lookChanges: on('look'),
  chestCm: on('look', 'measurements'),
  waistCm: on('look', 'measurements'),
  hipsCm: on('look', 'measurements'),
  inseamCm: on('look', 'measurements'),
  shouldersCm: on('look', 'measurements'),
  topSize: on('look', 'measurements'),
  nationality: on('look', 'lookDetails'),
  facialHair: on('look', 'lookDetails'),
  // Work & experience
  isUnionMember: on('work'),
  fears: on('work'),
  categories: on('work', 'workTypes'),
  actingExperience: on('work', 'specialties'),
  commercialExperience: on('work', 'specialties'),
  modelingExperience: on('work', 'specialties'),
  specializations: on('work', 'specialties'),
  actingGenres: on('work', 'specialties'),
  rolePreferences: on('work', 'specialties'),
  modelingPreferences: on('work', 'specialties'),
  onCameraSpeaking: on('work', 'specialties'),
  preferredIndustries: on('work', 'specialties'),
  contentTypes: on('work', 'specialties'),
  training: on('work', 'training'),
  recentBrands: on('work', 'recentBrands'),
  notOpenTo: on('work', 'notOpenTo'),
  // Availability & travel
  availabilityStatus: on('availability'),
  busyUntil: on('availability'),
  availableFrom: on('availability'),
  travelReadiness: on('availability'),
  travelGovernorates: on('availability'),
  hasPassport: on('availability'),
  // The server derives it from travelReadiness ("How far you travel").
  openToTravel: on('availability'),
  remoteWork: on('availability', 'workPreferences'),
  workSchedule: on('availability', 'workPreferences'),
  // No longer asked.
  bloodType: { notAsked: true },
  maritalStatus: { notAsked: true },
  educationLevel: { notAsked: true },
  allergies: { notAsked: true },
  // Not edited here (unchanged).
  dob: { notEdited: 'set once at sign-up; the server refuses a change' },
  stageName: { notEdited: 'set at sign-up' },
  city: { notEdited: 'only the governorate is asked' },
  skills: { notEdited: 'the server mirrors it from skillsDetailed' },
};

/** The keys no page sends any more. */
export const PROFILE_KEYS_NOT_ASKED: readonly ProfileUpdateKey[] = (
  Object.keys(PROFILE_FIELD_HOMES) as ProfileUpdateKey[]
).filter((key) => 'notAsked' in PROFILE_FIELD_HOMES[key]);

// -----------------------------------------------------------------------------
// The card for what is missing
// -----------------------------------------------------------------------------

const COMPLETE = 100;

export interface MissingCardItem {
  readonly key: MissingItemKey;
  /** The reminder line ("Add a short bio"): profile.next.<key>. */
  readonly titleKey: string;
  /** The page that adds it. */
  readonly route: string;
}

function isMissingItemKey(key: string): key is MissingItemKey {
  return (MISSING_ITEM_KEYS as readonly string[]).includes(key);
}

/**
 * The rows of Edit profile's "N things left" card: one per missing item the
 * server names, in its order, each opening the page that adds it. A key this
 * build does not know has no page to open and is left out. None (or a
 * complete profile): no card.
 */
export function missingCardItems(profile: {
  readonly completeness: number;
  readonly missingItems?: readonly string[] | null;
}): MissingCardItem[] {
  if (profile.completeness >= COMPLETE) return [];
  const seen = new Set<string>();
  const items: MissingCardItem[] = [];
  for (const key of profile.missingItems ?? []) {
    if (seen.has(key) || !isMissingItemKey(key)) continue;
    seen.add(key);
    items.push({ key, titleKey: `profile.next.${key}`, route: MISSING_ITEM_ROUTES[key] });
  }
  return items;
}
