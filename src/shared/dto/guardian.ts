import { z } from 'zod';

import { RoleGenderValues } from '../enums';
import { EgyptGovernorates } from '../taxonomy/egypt';
import { SafeNameField } from './name';

// =============================================================================
// Guardian-managed minors (contract B7). Mirror of the backend's
// src/shared/dto/guardian.ts. Everything here sits behind the server's
// GUARDIAN_MINORS switch, which is off until a safety and legal check: with
// it off the two guardian routes answer 403 ACCOUNT_TYPE_UNAVAILABLE and no
// view carries the keys below.
// =============================================================================

// -----------------------------------------------------------------------------
// GET /v1/public/features (anonymous) → 200 { guardianMinors: boolean },
// Cache-Control: public, max-age=60.
// -----------------------------------------------------------------------------

export const PublicFeatures = z.object({ guardianMinors: z.boolean() });
export type PublicFeatures = z.infer<typeof PublicFeatures>;

/** Every switch off: what the app assumes until the server says otherwise. */
export const PUBLIC_FEATURES_OFF: PublicFeatures = { guardianMinors: false };

/**
 * The answer as the app reads it. Anything but a clear `true` is off: a
 * missing key (an older server), another type, or a body that is not an
 * object at all.
 */
export function readPublicFeatures(body: unknown): PublicFeatures {
  if (typeof body !== 'object' || body === null) return PUBLIC_FEATURES_OFF;
  return { guardianMinors: (body as { guardianMinors?: unknown }).guardianMinors === true };
}

// -----------------------------------------------------------------------------
// The guardian's consent on a guardian-managed profile. It starts PENDING
// and follows the guardian's own talent ID verification (NATIONAL_ID /
// PASSPORT): approved → APPROVED, rejected → REJECTED, a live check's
// result as it stands (EXPIRED included).
// -----------------------------------------------------------------------------

export const GuardianConsentStatusValues = ['PENDING', 'APPROVED', 'REJECTED', 'EXPIRED'] as const;
export type GuardianConsentStatus = (typeof GuardianConsentStatusValues)[number];

/** The tick on guardian setup, as stored (B5 consent kinds). */
export const GUARDIAN_CONSENT_KIND = 'GUARDIAN_CONSENT';
export const GUARDIAN_CONSENT_VERSION = '2026-12-21';

export const GuardianConsentInput = z.object({
  kind: z.literal(GUARDIAN_CONSENT_KIND),
  version: z.string().trim().min(1).max(40),
});

// -----------------------------------------------------------------------------
// POST /v1/talents/me/guardian-setup (TALENT token, guardian account) →
// 201 TalentPublicView (owner view: guardianManaged, guardianName,
// guardianConsentStatus PENDING). The same body again → 200, the same view,
// nothing written. Refusals, in the server's order: 403 role / type guards;
// 403 ACCOUNT_TYPE_UNAVAILABLE `params { type: "GUARDIAN" }` (switch off);
// 400 VALIDATION_FAILED; 400 GUARDIAN_CHILD_AGE_INVALID `params.field
// "dob"`; 400 CONSENT_REQUIRED `params.field "consents"`; 400
// CONSENT_KIND_NOT_ALLOWED / CONSENT_VERSION_UNKNOWN; 403
// GUARDIAN_ACCOUNT_REQUIRED (not a guardian account); 409
// TALENT_PROFILE_EXISTS (another profile is already there).
// -----------------------------------------------------------------------------

/** The guardian's own name: the rules of the account's fullName. */
export const GUARDIAN_NAME_MIN_LENGTH = 2;
export const GUARDIAN_NAME_MAX_LENGTH = 120;
/** The child's display name: the rules of a talent's displayName. */
export const CHILD_DISPLAY_NAME_MIN_LENGTH = 2;
export const CHILD_DISPLAY_NAME_MAX_LENGTH = 80;
/** A guardian-managed child is under 18. */
export const GUARDIAN_CHILD_AGE_LIMIT_YEARS = 18;

/**
 * A child's date of birth: a real date, not in the future, and less than
 * 18 years ago (the 18th birthday is still to come). UTC calendar, as the
 * adult check in talent.ts counts it.
 */
export function isChildDob(iso: string, now: Date = new Date()): boolean {
  const dob = new Date(iso);
  if (Number.isNaN(dob.getTime())) return false;
  if (dob > now) return false;
  const adultCutoff = new Date(now);
  adultCutoff.setUTCFullYear(adultCutoff.getUTCFullYear() - GUARDIAN_CHILD_AGE_LIMIT_YEARS);
  return dob > adultCutoff;
}

export const GuardianSetupInput = z.object({
  guardianName: SafeNameField(GUARDIAN_NAME_MIN_LENGTH, GUARDIAN_NAME_MAX_LENGTH),
  displayName: z.string().trim().min(CHILD_DISPLAY_NAME_MIN_LENGTH).max(CHILD_DISPLAY_NAME_MAX_LENGTH),
  dob: z
    .string()
    .datetime()
    .refine((iso) => isChildDob(iso), { message: 'The child must be under 18' }),
  gender: z.enum(RoleGenderValues),
  governorate: z.enum(EgyptGovernorates),
  consents: z.array(GuardianConsentInput).min(1).max(1),
});
export type GuardianSetupBody = z.infer<typeof GuardianSetupInput>;
