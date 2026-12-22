import { PLAYING_AGE_MAX, PLAYING_AGE_MIN, TALENT_MIN_AGE_YEARS } from '../shared/dto/talent';

import type { TalentBasicsDraft } from './onboarding-progress';
import { phoneInputToE164 } from './phone-input';

// =============================================================================
// The talent setup's Basics and the profile it creates (the design's "Your
// talent profile"). Pure: the screen translates the copy keys and
// useFormErrors decides when each is shown.
//
// The design asks Display name, Age (18+), Governorate / city, Height and
// the Playing age range. The server needs a date of birth (age is worked
// out from it), a gender and a governorate to create a profile, and the
// mobile number is only ever asked here, so those three stay, drawn as the
// design draws its fields.
// =============================================================================

/** The fields in screen order, so the first error is the topmost. */
export const TALENT_BASICS_FIELDS = [
  'displayName',
  'dob',
  'gender',
  'governorate',
  'phone',
  'heightCm',
  'playingAge',
] as const;

export type TalentBasicsField = (typeof TALENT_BASICS_FIELDS)[number];

export const TALENT_BASICS_ERROR_COPY = {
  displayName: 'setup.basics.errors.displayName',
  dob: 'setup.basics.errors.dob',
  dobUnderage: 'setup.basics.errors.adultsOnly',
  gender: 'setup.basics.errors.gender',
  governorate: 'setup.basics.errors.governorate',
  phone: 'validation.phone.invalidFormat',
  heightCm: 'setup.basics.errors.height',
  playingAgeBoth: 'setup.basics.errors.playingAgeBoth',
  playingAgeRange: 'setup.basics.errors.playingAgeRange',
} as const;

const DISPLAY_NAME_MIN = 2;
const HEIGHT_MIN_CM = 100;
const HEIGHT_MAX_CM = 230;
/** A stage name shorter than the server's min(2) is treated as absent. */
const STAGE_NAME_MIN = 2;

/** YYYY-MM-DD that is a real calendar day. */
export function isValidDob(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

/** Whole years since a YYYY-MM-DD date of birth, on the UTC calendar; null if invalid. */
export function ageInYears(value: string, now: Date = new Date()): number | null {
  if (!isValidDob(value)) return null;
  const dob = new Date(`${value}T00:00:00.000Z`);
  const beforeBirthday =
    now.getUTCMonth() < dob.getUTCMonth() ||
    (now.getUTCMonth() === dob.getUTCMonth() && now.getUTCDate() < dob.getUTCDate());
  return now.getUTCFullYear() - dob.getUTCFullYear() - (beforeBirthday ? 1 : 0);
}

/** The latest date of birth the picker offers: 18 years ago today (UTC calendar). */
export function latestAdultDob(now: Date = new Date()): Date {
  return new Date(Date.UTC(now.getUTCFullYear() - TALENT_MIN_AGE_YEARS, now.getUTCMonth(), now.getUTCDate()));
}

function wholeNumber(value: string): number | null {
  const trimmed = value.trim();
  return /^\d+$/.test(trimmed) ? Number.parseInt(trimmed, 10) : null;
}

/** Copy keys for every field that is missing or wrong right now. */
export function talentBasicsIssues(
  draft: TalentBasicsDraft,
  now: Date = new Date(),
): Partial<Record<TalentBasicsField, string>> {
  const issues: Partial<Record<TalentBasicsField, string>> = {};
  if (draft.displayName.trim().length < DISPLAY_NAME_MIN) {
    issues.displayName = TALENT_BASICS_ERROR_COPY.displayName;
  }
  const age = ageInYears(draft.dob, now);
  if (age === null) issues.dob = TALENT_BASICS_ERROR_COPY.dob;
  else if (age < TALENT_MIN_AGE_YEARS) issues.dob = TALENT_BASICS_ERROR_COPY.dobUnderage;
  if (!draft.gender) issues.gender = TALENT_BASICS_ERROR_COPY.gender;
  if (!draft.governorate) issues.governorate = TALENT_BASICS_ERROR_COPY.governorate;
  if (phoneInputToE164(draft.phone) === null) issues.phone = TALENT_BASICS_ERROR_COPY.phone;
  if (draft.heightCm.trim()) {
    const height = wholeNumber(draft.heightCm);
    if (height === null || height < HEIGHT_MIN_CM || height > HEIGHT_MAX_CM) {
      issues.heightCm = TALENT_BASICS_ERROR_COPY.heightCm;
    }
  }
  const from = draft.playingAgeMin.trim();
  const to = draft.playingAgeMax.trim();
  if (from || to) {
    const min = wholeNumber(from);
    const max = wholeNumber(to);
    if (!from || !to) issues.playingAge = TALENT_BASICS_ERROR_COPY.playingAgeBoth;
    else if (
      min === null ||
      max === null ||
      min < PLAYING_AGE_MIN ||
      max > PLAYING_AGE_MAX ||
      min > max
    ) {
      issues.playingAge = TALENT_BASICS_ERROR_COPY.playingAgeRange;
    }
  }
  return issues;
}

/** Basics can be left: nothing is missing or wrong. */
export function talentBasicsReady(draft: TalentBasicsDraft, now: Date = new Date()): boolean {
  return Object.keys(talentBasicsIssues(draft, now)).length === 0;
}

/** The display name Basics starts with: the stage name, else the sign-up name. */
export function initialDisplayName(signup: { stageName?: string; fullName: string }): string {
  const stage = signup.stageName?.trim() ?? '';
  return stage.length >= STAGE_NAME_MIN ? stage : signup.fullName.trim();
}

/**
 * The POST /talents/me body, before CreateTalentProfileInput checks it.
 * Optional answers are sent only when given; the playing age only as a pair.
 */
export function buildCreateTalentProfile(input: {
  basics: TalentBasicsDraft;
  categories: readonly string[];
  /** The working name from sign-up (sent as stageName). */
  stageName?: string;
}): Record<string, unknown> {
  const { basics } = input;
  const stageName = input.stageName?.trim() ?? '';
  const height = wholeNumber(basics.heightCm);
  const min = wholeNumber(basics.playingAgeMin);
  const max = wholeNumber(basics.playingAgeMax);
  return {
    displayName: basics.displayName.trim(),
    ...(stageName.length >= STAGE_NAME_MIN ? { stageName } : {}),
    dob: `${basics.dob}T00:00:00.000Z`,
    gender: basics.gender,
    governorate: basics.governorate,
    ...(basics.city ? { city: basics.city } : {}),
    categories: [...input.categories],
    ...(height !== null ? { heightCm: height } : {}),
    ...(min !== null && max !== null ? { playingAgeMin: min, playingAgeMax: max } : {}),
    // As before: every new profile speaks Arabic, in the Egyptian dialect,
    // until the profile says otherwise.
    languages: ['Arabic'],
    dialects: ['EGYPTIAN'],
  };
}
