// Relative imports: jest's logic project resolves no path aliases.
import type { SkillPick, SocialLink, TalentPublicView } from '../shared/dto/talent';
import { SocialPlatformValues, type Dialect, type GenderIdentity, type SocialPlatform } from '../shared/enums';
import { genderOf, viewGenderIdentity } from '../shared/enums/value-mapping';
import type { SkillIndexEntry } from '../shared/taxonomy/skill-taxonomy';
import { canonicalLanguage } from '../shared/taxonomy/languages';

import { isEgyptGovernorate } from './location-labels';
import type { SkillLevelLadders } from './skill-levels';
import { skillPicksForSave } from './skill-picks';
import { normalizeSocialInput, socialUrlToHandle } from './social-links';

// =============================================================================
// Edit profile's form and the PATCH it sends (app/profile-edit.tsx).
// -----------------------------------------------------------------------------
// The form loaded once and sent every field on Save, social links included,
// so a value saved meanwhile in another editor (Look & sizes, Complete your
// profile) was written back over with the old one. A cleared bio, height or
// weight went as `undefined`, which the server reads as "leave it", so the
// toast said "Profile saved" and the old value came back.
//
// Now:
//   - Save sends only the fields the talent changed here (changedFields
//     against the baseline: the profile as last read).
//   - A cleared bio goes as null, which erases it.
//   - A cleared height or weight goes as null only once the server takes
//     null there (SERVER_CLEARS_BODY_STATS). Until then the field says it
//     cannot be removed yet (blockedClears) and Save waits, so the screen
//     never claims a save the server did not make.
//   - Coming back to the screen re-reads the profile; every field the talent
//     has not touched takes the fresh value (refreshUntouched).
// =============================================================================

export type ProfileSocialRaw = Record<SocialPlatform, string>;

export interface ProfileEditForm {
  displayName: string;
  bio: string;
  heightCm: string;
  weightKg: string;
  openToTravel: boolean;
  /** Structured picks; the server mirrors bare values into `skills`. */
  skillsDetailed: SkillPick[];
  dialects: Dialect[];
  governorate: string;
  languages: string[];
  /** Null until known; an old OTHER reads as Prefer not to say. */
  gender: GenderIdentity | null;
  /** Saved on its own as soon as it uploads; never part of the PATCH. */
  photoUrl: string | null;
  /** Free-form text per platform (@handle / handle / URL). */
  socialRaw: ProfileSocialRaw;
}

/** The fields Save can send, in screen order. `photoUrl` is not one. */
export const PROFILE_EDIT_SAVED_FIELDS = [
  'displayName',
  'heightCm',
  'weightKg',
  'gender',
  'governorate',
  'languages',
  'openToTravel',
  'bio',
  'skillsDetailed',
  'dialects',
  'socialRaw',
] as const satisfies readonly (keyof ProfileEditForm)[];

export type ProfileEditSavedField = (typeof PROFILE_EDIT_SAVED_FIELDS)[number];

/**
 * BACKEND DEPENDENCY. Whether PATCH /v1/talents/me takes `heightCm: null` and
 * `weightKg: null` to clear them. On origin/main today both are
 * `z.number().int()...optional()`: null is refused (400), and absent keeps
 * the stored value. `bio` is already `.nullish()` and clears with null.
 *
 * When the backend accepts null for both, set this to true AND make the two
 * fields `.nullish()` in src/shared/dto/talent.ts (TalentProfileFields), the
 * mirror of the backend schema. Edit profile then sends null for a cleared
 * height or weight, and the "cannot be removed yet" message goes away.
 */
export const SERVER_CLEARS_BODY_STATS = false;

/** The body stats Edit profile cannot clear while the server refuses null. */
export const BODY_STAT_FIELDS = ['heightCm', 'weightKg'] as const;
export type BodyStatField = (typeof BODY_STAT_FIELDS)[number];

export function emptyProfileSocialRaw(): ProfileSocialRaw {
  return Object.fromEntries(SocialPlatformValues.map((p) => [p, ''])) as ProfileSocialRaw;
}

/** The form as the profile stands. */
export function profileEditFormOf(p: TalentPublicView): ProfileEditForm {
  const socialRaw = emptyProfileSocialRaw();
  for (const link of p.socialLinks) socialRaw[link.platform] = socialUrlToHandle(link);
  return {
    displayName: p.displayName,
    bio: p.bio ?? '',
    heightCm: p.heightCm !== null ? String(p.heightCm) : '',
    weightKg: p.weightKg !== null ? String(p.weightKg) : '',
    openToTravel: p.openToTravel,
    skillsDetailed: [...p.skillsDetailed],
    dialects: [...p.dialects],
    governorate: p.governorate,
    // Older rows carry codes ('ar') or odd casing; edit the canonical names.
    languages: [...new Set(p.languages.map((l) => canonicalLanguage(l) ?? l))],
    gender: viewGenderIdentity(p),
    photoUrl: p.primaryPhotoUrl,
    socialRaw,
  };
}

/**
 * The raw per-platform inputs as the wire socialLinks array (canonical
 * order; empty and invalid rows dropped — invalid rows block the save on
 * their own).
 */
export function toSocialLinks(raw: ProfileSocialRaw): SocialLink[] {
  const links: SocialLink[] = [];
  for (const platform of SocialPlatformValues) {
    const value = raw[platform].trim();
    if (value.length === 0) continue;
    const url = normalizeSocialInput(platform, value);
    if (url !== null) links.push({ platform, url });
  }
  return links;
}

/** A typed whole number, or null when empty or not a number. */
function wholeNumber(value: string): number | null {
  if (value.trim() === '') return null;
  const n = Number.parseInt(value, 10);
  return Number.isFinite(n) ? n : null;
}

function sameSet(a: readonly string[], b: readonly string[]): boolean {
  const left = new Set(a);
  const right = new Set(b);
  return left.size === right.size && [...left].every((value) => right.has(value));
}

/** Whether one field reads the same in both forms, as the server would store it. */
export function sameField(field: ProfileEditSavedField, a: ProfileEditForm, b: ProfileEditForm): boolean {
  switch (field) {
    case 'displayName':
    case 'bio':
      return a[field].trim() === b[field].trim();
    case 'heightCm':
    case 'weightKg': {
      if (a[field].trim() === b[field].trim()) return true;
      const n = wholeNumber(a[field]);
      return n !== null && n === wholeNumber(b[field]);
    }
    case 'languages':
    case 'dialects':
      // Ticking off and on again is no change.
      return sameSet(a[field], b[field]);
    case 'skillsDetailed':
      return JSON.stringify(a.skillsDetailed) === JSON.stringify(b.skillsDetailed);
    case 'socialRaw':
      return SocialPlatformValues.every((p) => a.socialRaw[p].trim() === b.socialRaw[p].trim());
    case 'openToTravel':
    case 'governorate':
    case 'gender':
      return a[field] === b[field];
  }
}

/** The fields the talent changed here, against the profile as last read. */
export function changedFields(baseline: ProfileEditForm, form: ProfileEditForm): ProfileEditSavedField[] {
  return PROFILE_EDIT_SAVED_FIELDS.filter((field) => !sameField(field, baseline, form));
}

/**
 * Body stats the talent emptied that the server cannot clear yet: each gets
 * its own message under the field, and Save waits.
 */
export function blockedClears(
  baseline: ProfileEditForm,
  form: ProfileEditForm,
  clearsBodyStats: boolean = SERVER_CLEARS_BODY_STATS,
): BodyStatField[] {
  if (clearsBodyStats) return [];
  return BODY_STAT_FIELDS.filter((field) => form[field].trim() === '' && baseline[field].trim() !== '');
}

export interface ProfileEditPatchContext {
  readonly skillIndex: ReadonlyMap<string, SkillIndexEntry>;
  readonly skillLevels: SkillLevelLadders;
  /** The server knows the B3a lists: the identity goes with the gender key. */
  readonly newValueLists: boolean;
  /** Defaults to SERVER_CLEARS_BODY_STATS. */
  readonly clearsBodyStats?: boolean;
}

/**
 * The PATCH body (before the schema check): only the changed fields. A
 * cleared bio is null; a cleared height or weight is null where the server
 * takes it, and left out otherwise (blockedClears keeps Save from running).
 */
export function profileEditPatch(
  baseline: ProfileEditForm,
  form: ProfileEditForm,
  context: ProfileEditPatchContext,
): Record<string, unknown> {
  const clearsBodyStats = context.clearsBodyStats ?? SERVER_CLEARS_BODY_STATS;
  const out: Record<string, unknown> = {};
  for (const field of changedFields(baseline, form)) {
    switch (field) {
      case 'displayName':
        out.displayName = form.displayName.trim();
        break;
      case 'bio': {
        const bio = form.bio.trim();
        out.bio = bio === '' ? null : bio;
        break;
      }
      case 'heightCm':
      case 'weightKg': {
        if (form[field].trim() === '') {
          if (clearsBodyStats) out[field] = null;
          break;
        }
        // A typed value that is not a number goes as typed: the schema
        // check flags it under the field.
        out[field] = wholeNumber(form[field]) ?? form[field];
        break;
      }
      case 'openToTravel':
        out.openToTravel = form.openToTravel;
        break;
      case 'skillsDetailed':
        // Levels made valid for each skill's current scale, so the server
        // never refuses a level the talent cannot see.
        out.skillsDetailed = skillPicksForSave(form.skillsDetailed, context.skillIndex, context.skillLevels);
        break;
      case 'dialects':
        out.dialects = [...form.dialects];
        break;
      case 'governorate':
        if (isEgyptGovernorate(form.governorate)) out.governorate = form.governorate;
        break;
      case 'languages':
        out.languages = [...form.languages];
        break;
      case 'gender':
        // An unknown gender is never written blank. The gender key carries
        // MALE, FEMALE or OTHER; the identity goes too where it is stored.
        if (form.gender) {
          out.gender = genderOf(form.gender);
          if (context.newValueLists) out.genderIdentity = form.gender;
        }
        break;
      case 'socialRaw':
        // Full-array replace of what this form shows: clearing every row
        // clears the icon row.
        out.socialLinks = toSocialLinks(form.socialRaw);
        break;
    }
  }
  return out;
}

/**
 * Back on the screen with a fresh read of the profile: every field the
 * talent has not touched takes the fresh value; the touched ones stay as
 * typed. The fresh profile becomes the baseline, so Save sends a touched
 * field only if it still differs from what the server holds now.
 */
export function refreshUntouched(
  baseline: ProfileEditForm,
  form: ProfileEditForm,
  fresh: ProfileEditForm,
): { baseline: ProfileEditForm; form: ProfileEditForm } {
  const next: ProfileEditForm = { ...form, photoUrl: fresh.photoUrl };
  for (const field of PROFILE_EDIT_SAVED_FIELDS) {
    if (sameField(field, baseline, form)) {
      (next as unknown as Record<string, unknown>)[field] = fresh[field];
    }
  }
  return { baseline: fresh, form: next };
}
