import type { SetRoleInput } from '../shared/dto/auth';
import { Roles } from '../shared/enums';

import { referralFailureFromError, type ReferralFailure } from './referral-signup';

// =============================================================================
// The referral safety net at talent profile creation (docs/referral/CONTRACT.md
// §4) — the pure half. With the switch on, POST /v1/talents/me answers
// REFERRAL_CODE_REQUIRED (or _INVALID) for a talent whose role is confirmed
// but who has no profile and no redemption (an account that confirmed its
// role on an older build, or before the switch). The wizard's basics step
// then shows the Referral code field; its code is redeemed through
// POST /v1/auth/role with role TALENT (the backend redeems for a confirmed
// user with no profile), and the profile is created again.
// =============================================================================

export type ProfileCreateOutcome<T> =
  | { kind: 'created'; profile: T }
  /** Show the failure under the Referral code field (revealing it). */
  | { kind: 'referralRefused'; failure: ReferralFailure };

/** A POST /talents/me refusal the Referral code field answers, or null. */
export function profileReferralFailure(value: unknown): ReferralFailure | null {
  const failure = referralFailureFromError(value);
  // EMAIL_NOT_ALLOWED is a role-call refusal; at profile create it is not the field's.
  return failure && failure.kind !== 'emailNotAllowed' ? failure : null;
}

/**
 * With a code (the field is shown): redeem it through POST /auth/role, then
 * create the profile. Without one: create the profile. A referral refusal
 * from either call comes back as `referralRefused`; any other failure is
 * thrown for the screen (a 409 there is still "the profile exists").
 * The role call is idempotent for a user who already redeemed, so a retry
 * after a failed create simply calls it again.
 */
export async function createProfileWithReferral<T>(input: {
  /** The field's normalised code once the field is shown; else undefined. */
  referralCode: string | undefined;
  setRole: (body: SetRoleInput) => Promise<unknown>;
  createProfile: () => Promise<T>;
}): Promise<ProfileCreateOutcome<T>> {
  if (input.referralCode) {
    try {
      await input.setRole({
        role: Roles.TALENT,
        accountType: 'ADULT_TALENT',
        referralCode: input.referralCode,
      });
    } catch (err) {
      const failure = referralFailureFromError(err);
      if (failure) return { kind: 'referralRefused', failure };
      throw err;
    }
  }
  try {
    return { kind: 'created', profile: await input.createProfile() };
  } catch (err) {
    const failure = profileReferralFailure(err);
    if (failure) return { kind: 'referralRefused', failure };
    throw err;
  }
}

