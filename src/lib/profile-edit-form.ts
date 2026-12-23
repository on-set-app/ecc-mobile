// Relative imports: jest's logic project resolves no path aliases.
import type { SkillPick, SocialLink, TalentPublicView } from '../shared/dto/talent';
import {
  SocialPlatformValues,
  type BodyBuild,
  type ClothingSize,
  type Dialect,
  type EyeColor,
  type Eyewear,
  type GenderIdentity,
  type HairColor,
  type HairLength,
  type HairTexture,
  type SkinTone,
  type SocialPlatform,
} from '../shared/enums';
import { genderOf, viewGenderIdentity } from '../shared/enums/value-mapping';
import type { SkillIndexEntry } from '../shared/taxonomy/skill-taxonomy';
import { canonicalLanguage } from '../shared/taxonomy/languages';
import {
  FEAR_CHIPS,
  LOOK_CHANGE_CHIPS,
  type FearChip,
  type LookChangeChip,
} from '../shared/taxonomy/attributes';

import { isEgyptGovernorate } from './location-labels';
import type { SkillLevelLadders } from './skill-levels';
import { skillPicksForSave } from './skill-picks';
import { normalizeSocialInput, socialUrlToHandle } from './social-links';

// =============================================================================
// The Edit profile pages' form and the PATCH each one sends.
// -----------------------------------------------------------------------------
// Edit profile is a list; each of its pages (Basics, About & links, Skills &
// languages, Look & sizes, Work & experience) edits some of these fields
// and has its own Save (src/lib/profile-edit-pages.ts says which).
//
// The form used to load once and send every field on Save, so a value saved
// meanwhile in another editor was written back over with the old one, and a
// cleared bio, height or weight went as `undefined`, which the server reads
// as "leave it". Now:
//   - Save sends only the fields the talent changed on that page
//     (changedFields against the baseline: the profile as last read).
//   - A cleared bio, height, weight, shoe size, tattoo place or scars goes as
//     null, which erases it.
//   - Coming back to a page re-reads the profile; every field the talent has
//     not touched takes the fresh value (refreshUntouched).
//
// Blood type, marital status, education and allergies are no longer asked:
// producers never see them. They are not in this form, so no page sends
// them and a stored answer stays as it is.
// =============================================================================

export type ProfileSocialRaw = Record<SocialPlatform, string>;

export interface ProfileEditForm {
  // Basics
  displayName: string;
  /** Null until known; an old OTHER reads as Prefer not to say. */
  gender: GenderIdentity | null;
  governorate: string;
  // About & links
  bio: string;
  /** Free-form text per platform (@handle / handle / URL). */
  socialRaw: ProfileSocialRaw;
  // Skills & languages
  /** Structured picks; the server mirrors bare values into `skills`. */
  skillsDetailed: SkillPick[];
  languages: string[];
  dialects: Dialect[];
  // Look & sizes
  heightCm: string;
  weightKg: string;
  build: BodyBuild | null;
  skinTone: SkinTone | null;
  hairColor: HairColor | null;
  hairTexture: HairTexture | null;
  hairLength: HairLength | null;
  eyeColor: EyeColor | null;
  eyewear: Eyewear | null;
  clothingSize: ClothingSize | null;
  /** Raw digits; 20–60 (EU). */
  shoeSizeEu: string;
  /** Tri-state: null is never answered. */
  hasTattoo: boolean | null;
  /** Only with a tattoo. */
  tattooLocation: string;
  hasBraces: boolean | null;
  scars: string;
  lookChanges: LookChangeChip[];
  // Work & experience
  isUnionMember: boolean | null;
  fears: FearChip[];
  /** Saved on its own as soon as it uploads; never part of the PATCH. */
  photoUrl: string | null;
}

/** Every field a page can send, in page order. `photoUrl` is not one. */
export const PROFILE_EDIT_SAVED_FIELDS = [
  'displayName',
  'gender',
  'governorate',
  'bio',
  'socialRaw',
  'skillsDetailed',
  'languages',
  'dialects',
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
  'isUnionMember',
  'fears',
] as const satisfies readonly (keyof ProfileEditForm)[];

export type ProfileEditSavedField = (typeof PROFILE_EDIT_SAVED_FIELDS)[number];

/** The four answers no page asks any more; never sent. */
export const PROFILE_FIELDS_NO_LONGER_ASKED = ['bloodType', 'maritalStatus', 'educationLevel', 'allergies'] as const;

export const SHOE_SIZE_MIN = 20;
export const SHOE_SIZE_MAX = 60;

export function emptyProfileSocialRaw(): ProfileSocialRaw {
  return Object.fromEntries(SocialPlatformValues.map((p) => [p, ''])) as ProfileSocialRaw;
}

function numberText(value: number | null | undefined): string {
  return value === null || value === undefined ? '' : String(value);
}

/** The form as the profile stands. */
export function profileEditFormOf(p: TalentPublicView): ProfileEditForm {
  const socialRaw = emptyProfileSocialRaw();
  for (const link of p.socialLinks) socialRaw[link.platform] = socialUrlToHandle(link);
  return {
    displayName: p.displayName,
    gender: viewGenderIdentity(p),
    governorate: p.governorate,
    bio: p.bio ?? '',
    socialRaw,
    skillsDetailed: [...p.skillsDetailed],
    // Older rows carry codes ('ar') or odd casing; edit the canonical names.
    languages: [...new Set(p.languages.map((l) => canonicalLanguage(l) ?? l))],
    dialects: [...p.dialects],
    heightCm: numberText(p.heightCm),
    weightKg: numberText(p.weightKg),
    build: p.build ?? null,
    skinTone: p.skinTone ?? null,
    hairColor: p.hairColor ?? null,
    hairTexture: p.hairTexture ?? null,
    hairLength: p.hairLength ?? null,
    eyeColor: p.eyeColor ?? null,
    eyewear: p.eyewear ?? null,
    clothingSize: p.clothingSize ?? null,
    shoeSizeEu: numberText(p.shoeSizeEu),
    hasTattoo: p.hasTattoo ?? null,
    tattooLocation: p.tattooLocation ?? '',
    hasBraces: p.hasBraces ?? null,
    scars: p.scars ?? '',
    // Keep only the chips this build knows; unknown server values are dropped.
    lookChanges: LOOK_CHANGE_CHIPS.filter((c) => (p.lookChanges ?? []).includes(c)),
    isUnionMember: p.isUnionMember ?? null,
    fears: FEAR_CHIPS.filter((c) => (p.fears ?? []).includes(c)),
    photoUrl: p.primaryPhotoUrl,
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

/** A typed shoe size outside 20–60 (EU); empty is fine. */
export function shoeSizeOutOfRange(value: string): boolean {
  if (value.trim() === '') return false;
  const n = wholeNumber(value);
  return n === null || n < SHOE_SIZE_MIN || n > SHOE_SIZE_MAX;
}

function sameSet(a: readonly string[], b: readonly string[]): boolean {
  const left = new Set(a);
  const right = new Set(b);
  return left.size === right.size && [...left].every((value) => right.has(value));
}

/** The tattoo place as it would be stored: nothing without a tattoo. */
function tattooPlaceOf(form: ProfileEditForm): string {
  return form.hasTattoo === true ? form.tattooLocation.trim() : '';
}

/** Whether one field reads the same in both forms, as the server would store it. */
export function sameField(field: ProfileEditSavedField, a: ProfileEditForm, b: ProfileEditForm): boolean {
  switch (field) {
    case 'displayName':
    case 'bio':
    case 'scars':
      return a[field].trim() === b[field].trim();
    case 'tattooLocation':
      return tattooPlaceOf(a) === tattooPlaceOf(b);
    case 'heightCm':
    case 'weightKg':
    case 'shoeSizeEu': {
      if (a[field].trim() === b[field].trim()) return true;
      const n = wholeNumber(a[field]);
      return n !== null && n === wholeNumber(b[field]);
    }
    case 'languages':
    case 'dialects':
    case 'lookChanges':
    case 'fears':
      // Ticking off and on again is no change.
      return sameSet(a[field], b[field]);
    case 'skillsDetailed':
      return JSON.stringify(a.skillsDetailed) === JSON.stringify(b.skillsDetailed);
    case 'socialRaw':
      return SocialPlatformValues.every((p) => a.socialRaw[p].trim() === b.socialRaw[p].trim());
    case 'governorate':
    case 'gender':
    case 'build':
    case 'skinTone':
    case 'hairColor':
    case 'hairTexture':
    case 'hairLength':
    case 'eyeColor':
    case 'eyewear':
    case 'clothingSize':
    case 'hasTattoo':
    case 'hasBraces':
    case 'isUnionMember':
      return a[field] === b[field];
  }
}

/**
 * The fields the talent changed, against the profile as last read; with
 * `fields`, only among those (one page's).
 */
export function changedFields(
  baseline: ProfileEditForm,
  form: ProfileEditForm,
  fields: readonly ProfileEditSavedField[] = PROFILE_EDIT_SAVED_FIELDS,
): ProfileEditSavedField[] {
  return fields.filter((field) => !sameField(field, baseline, form));
}

export interface ProfileEditPatchContext {
  readonly skillIndex: ReadonlyMap<string, SkillIndexEntry>;
  readonly skillLevels: SkillLevelLadders;
  /** The server knows the B3a lists: the identity goes with the gender key. */
  readonly newValueLists: boolean;
}

/** Trimmed text, or null to erase it. */
function textOrNull(value: string): string | null {
  const trimmed = value.trim();
  return trimmed === '' ? null : trimmed;
}

/** A typed number, null when cleared; a value that is not a number goes as typed, for the schema to flag. */
function numberOrNull(value: string): number | string | null {
  if (value.trim() === '') return null;
  return wholeNumber(value) ?? value;
}

/**
 * The PATCH body (before the schema check): only the changed fields, among
 * `fields` (one page's; every field by default). A cleared text or number
 * is null.
 */
export function profileEditPatch(
  baseline: ProfileEditForm,
  form: ProfileEditForm,
  context: ProfileEditPatchContext,
  fields: readonly ProfileEditSavedField[] = PROFILE_EDIT_SAVED_FIELDS,
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const field of changedFields(baseline, form, fields)) {
    switch (field) {
      case 'displayName':
        out.displayName = form.displayName.trim();
        break;
      case 'bio':
      case 'scars':
        out[field] = textOrNull(form[field]);
        break;
      case 'tattooLocation':
        // Only with a tattoo; answering No clears the place on the server.
        if (form.hasTattoo === true) out.tattooLocation = textOrNull(form.tattooLocation);
        break;
      case 'heightCm':
      case 'weightKg':
      case 'shoeSizeEu':
        out[field] = numberOrNull(form[field]);
        break;
      case 'skillsDetailed':
        // Levels made valid for each skill's current scale, so the server
        // never refuses a level the talent cannot see.
        out.skillsDetailed = skillPicksForSave(form.skillsDetailed, context.skillIndex, context.skillLevels);
        break;
      case 'dialects':
      case 'languages':
      case 'lookChanges':
      case 'fears':
        out[field] = [...form[field]];
        break;
      case 'governorate':
        if (isEgyptGovernorate(form.governorate)) out.governorate = form.governorate;
        break;
      case 'gender':
        // An unknown gender is never written blank. The gender key carries
        // MALE, FEMALE or OTHER; the identity goes too where it is stored.
        if (form.gender) {
          out.gender = genderOf(form.gender);
          if (context.newValueLists) out.genderIdentity = form.gender;
        }
        break;
      case 'build':
      case 'skinTone':
      case 'hairColor':
      case 'hairTexture':
      case 'hairLength':
      case 'eyeColor':
      case 'eyewear':
      case 'clothingSize':
      case 'hasTattoo':
      case 'hasBraces':
      case 'isUnionMember':
        // Picked answers only: an answer is changed, never typed away.
        if (form[field] !== null) out[field] = form[field];
        break;
      case 'socialRaw':
        // Full-array replace of what the page shows (every platform):
        // clearing every row clears the icon row.
        out.socialLinks = toSocialLinks(form.socialRaw);
        break;
    }
  }
  return out;
}

/**
 * Back on a page with a fresh read of the profile: every field the talent
 * has not touched takes the fresh value; the touched ones stay as typed.
 * The fresh profile becomes the baseline, so Save sends a touched field only
 * if it still differs from what the server holds now.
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
