// Relative imports: jest's logic project resolves no path aliases.
import {
  CHILD_DISPLAY_NAME_MAX_LENGTH,
  CHILD_DISPLAY_NAME_MIN_LENGTH,
  GUARDIAN_CONSENT_KIND,
  GUARDIAN_CONSENT_VERSION,
  GUARDIAN_NAME_MAX_LENGTH,
  GUARDIAN_NAME_MIN_LENGTH,
  GuardianSetupInput,
  isChildDob,
  type GuardianSetupBody,
} from '../shared/dto/guardian';
import { CONSENT_ERROR_CODES } from '../shared/constants/consents';
import { stripInvisibleNameChars } from '../shared/dto/name';
import type { TalentPublicView } from '../shared/dto/talent';
import type { RoleGender } from '../shared/enums';
import type { EgyptGovernorate } from '../shared/taxonomy/egypt';

import type { CodeCopy, FieldErrorMap } from './form-errors';
import { isGuardianUnavailable } from './guardian-minors';

// =============================================================================
// Guardian setup (B7, POST /v1/talents/me/guardian-setup): the form's checks,
// its body, and where each answer goes. Pure, so jest reaches every branch;
// app/guardian-setup.tsx carries it out.
//   * The guardian's name, the child's display name, date of birth (under
//     18, not in the future), gender, governorate, and the consent tick,
//     which Submit waits for.
//   * Nothing is sent while the switch is off: the screen is not offered
//     then, and a stale one says the setup is not open.
//   * A repeat answered 200 with the same view is a success like 201.
// =============================================================================

export const GUARDIAN_SETUP_FIELDS = [
  'guardianName',
  'displayName',
  'dob',
  'gender',
  'governorate',
  'consent',
] as const;

export type GuardianSetupField = (typeof GUARDIAN_SETUP_FIELDS)[number];

export interface GuardianSetupForm {
  readonly guardianName: string;
  readonly displayName: string;
  /** YYYY-MM-DD, or '' until picked. */
  readonly dob: string;
  readonly gender: RoleGender | null;
  readonly governorate: EgyptGovernorate | null;
  readonly consent: boolean;
}

export const GUARDIAN_SETUP_KEYS = {
  guardianName: 'guardian.setup.errors.guardianName',
  displayName: 'guardian.setup.errors.childName',
  dob: 'guardian.setup.errors.dob',
  gender: 'wizard.errors.gender',
  governorate: 'guardian.setup.errors.governorate',
  consent: 'guardian.setup.errors.consent',
  consentVersion: 'guardian.setup.errors.consentVersion',
  notGuardian: 'guardian.setup.errors.notGuardian',
  exists: 'guardian.setup.exists',
} as const;

const DAY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/** The picked day as the ISO datetime the server takes, or null when it is not a day. */
export function childDobIso(day: string): string | null {
  if (!DAY_PATTERN.test(day)) return null;
  const iso = `${day}T00:00:00.000Z`;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== day) return null;
  return iso;
}

function nameLength(value: string): number {
  return stripInvisibleNameChars(value).trim().length;
}

/** Every client check, as i18n keys per field (the screen translates them). */
export function guardianSetupErrorKeys(
  form: GuardianSetupForm,
  now: Date = new Date(),
): FieldErrorMap<GuardianSetupField> {
  const errors: FieldErrorMap<GuardianSetupField> = {};
  const guardianName = nameLength(form.guardianName);
  if (guardianName < GUARDIAN_NAME_MIN_LENGTH || guardianName > GUARDIAN_NAME_MAX_LENGTH) {
    errors.guardianName = GUARDIAN_SETUP_KEYS.guardianName;
  }
  const displayName = form.displayName.trim().length;
  if (displayName < CHILD_DISPLAY_NAME_MIN_LENGTH || displayName > CHILD_DISPLAY_NAME_MAX_LENGTH) {
    errors.displayName = GUARDIAN_SETUP_KEYS.displayName;
  }
  const dob = childDobIso(form.dob);
  if (!dob || !isChildDob(dob, now)) errors.dob = GUARDIAN_SETUP_KEYS.dob;
  if (!form.gender) errors.gender = GUARDIAN_SETUP_KEYS.gender;
  if (!form.governorate) errors.governorate = GUARDIAN_SETUP_KEYS.governorate;
  if (!form.consent) errors.consent = GUARDIAN_SETUP_KEYS.consent;
  return errors;
}

/** The body for a form that passed its checks; null if it did not. */
export function guardianSetupBody(form: GuardianSetupForm, now: Date = new Date()): GuardianSetupBody | null {
  if (Object.keys(guardianSetupErrorKeys(form, now)).length > 0) return null;
  const parsed = GuardianSetupInput.safeParse({
    guardianName: form.guardianName,
    displayName: form.displayName,
    dob: childDobIso(form.dob),
    gender: form.gender,
    governorate: form.governorate,
    consents: [{ kind: GUARDIAN_CONSENT_KIND, version: GUARDIAN_CONSENT_VERSION }],
  });
  return parsed.success ? parsed.data : null;
}

/** Refusals the form says itself: under a field, or as the one form message. */
export const GUARDIAN_SETUP_CODES: Readonly<Record<string, CodeCopy<GuardianSetupField>>> = {
  GUARDIAN_CHILD_AGE_INVALID: { field: 'dob', copyKey: GUARDIAN_SETUP_KEYS.dob },
  CONSENT_REQUIRED: { field: 'consent', copyKey: GUARDIAN_SETUP_KEYS.consent },
  // The tick's wording on this build is one the server no longer knows.
  // The B5 consent codes, from their one list.
  [CONSENT_ERROR_CODES.VersionUnknown]: { copyKey: GUARDIAN_SETUP_KEYS.consentVersion },
  [CONSENT_ERROR_CODES.KindNotAllowed]: { copyKey: GUARDIAN_SETUP_KEYS.consentVersion },
  GUARDIAN_ACCOUNT_REQUIRED: { copyKey: GUARDIAN_SETUP_KEYS.notGuardian },
};

/** Where the schema's paths (a VALIDATION_FAILED echo) sit on this form. */
export const GUARDIAN_SETUP_ISSUE_ALIASES: Readonly<Record<string, GuardianSetupField>> = {
  consents: 'consent',
};

export type GuardianSetupOutcome =
  /** 201, or a 200 repeat: the profile is there. */
  | { readonly kind: 'done'; readonly profile: TalentPublicView }
  /** 409 TALENT_PROFILE_EXISTS: this account already holds a profile. */
  | { readonly kind: 'exists' }
  /** The switch is off (locally, or 403 ACCOUNT_TYPE_UNAVAILABLE). */
  | { readonly kind: 'unavailable' }
  /** Any other refusal or failure: the screen places it (GUARDIAN_SETUP_CODES). */
  | { readonly kind: 'refused'; readonly error: unknown };

const TALENT_PROFILE_EXISTS = 'TALENT_PROFILE_EXISTS';

/** Send the setup, unless the switch is off (then nothing is called). */
export async function submitGuardianSetup(input: {
  readonly guardianMinors: boolean;
  readonly body: GuardianSetupBody;
  readonly send: (body: GuardianSetupBody) => Promise<TalentPublicView>;
}): Promise<GuardianSetupOutcome> {
  if (!input.guardianMinors) return { kind: 'unavailable' };
  try {
    return { kind: 'done', profile: await input.send(input.body) };
  } catch (error) {
    if (isGuardianUnavailable(error)) return { kind: 'unavailable' };
    if (typeof error === 'object' && error !== null && (error as { code?: unknown }).code === TALENT_PROFILE_EXISTS) {
      return { kind: 'exists' };
    }
    return { kind: 'refused', error };
  }
}
