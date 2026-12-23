import type { AccountTypeBody } from '../shared/dto/auth';
import { normalizeReferralCode } from '../shared/dto/referral';

import { referralFailureFromError, type ReferralFailure } from './referral-signup';

// =============================================================================
// The referral safety net at talent profile creation (docs/referral/CONTRACT.md
// §4) — the pure half. With the switch on, POST /v1/talents/me answers
// REFERRAL_CODE_REQUIRED (or _INVALID) for a talent whose type is confirmed
// but who has no profile and no redemption (an account that confirmed its
// type on an older build, or before the switch). The wizard's basics step
// then shows the Referral code field; its code is sent with
// POST /v1/auth/account-type {type: TALENT, referralCode}, and the profile
// is created again.
//
// The server redeems the code on a same-type call for a talent with no
// redemption yet (one seat; the usual referral refusals). The call answers
// a new session, which chooseAccountType stores at once. A code is sent at
// most once per screen: if the profile create still refuses afterwards, its
// refusal is shown under the field and Continue does not send that code
// again, so nothing loops.
//
// The talent setup also asks for the code up front: Referral code (optional)
// is the last field of the basics step, kept in the sign-up draft. The
// categories step, where the profile is created, sends that code here
// before the create (setupReferralCode); an empty field sends nothing.
// =============================================================================

/** The code the setup sends before the profile create: the field's, normalised, or none. */
export function setupReferralCode(fieldCode: string | null | undefined): string | undefined {
  return normalizeReferralCode(fieldCode ?? '') || undefined;
}

export type ProfileCreateOutcome<T> =
  | { kind: 'created'; profile: T }
  /** Show the failure under the Referral code field (revealing it). */
  | { kind: 'referralRefused'; failure: ReferralFailure };

/** A POST /talents/me refusal the Referral code field answers, or null. */
export function profileReferralFailure(value: unknown): ReferralFailure | null {
  const failure = referralFailureFromError(value);
  // EMAIL_NOT_ALLOWED is a type-call refusal; at profile create it is not the field's.
  return failure && failure.kind !== 'emailNotAllowed' ? failure : null;
}

/**
 * With a code (the field is shown) not sent before: send it with
 * POST /auth/account-type TALENT, then create the profile. A code already
 * sent (`sentCodes`) goes straight to the profile create. A referral refusal
 * from either call comes back as `referralRefused`; any other failure is
 * thrown for the screen (a 409 there is still "the profile exists").
 */
export async function createProfileWithReferral<T>(input: {
  /** The field's normalised code once the field is shown; else undefined. */
  referralCode: string | undefined;
  /** Codes the type call already took on this screen. */
  sentCodes: ReadonlySet<string>;
  chooseAccountType: (body: AccountTypeBody) => Promise<unknown>;
  /** Called once the type call has taken a code. */
  onCodeSent: (code: string) => void;
  createProfile: () => Promise<T>;
}): Promise<ProfileCreateOutcome<T>> {
  const code = input.referralCode;
  if (code && !input.sentCodes.has(code)) {
    try {
      await input.chooseAccountType({ type: 'TALENT', referralCode: code });
    } catch (err) {
      const failure = referralFailureFromError(err);
      if (failure) return { kind: 'referralRefused', failure };
      throw err;
    }
    input.onCodeSent(code);
  }
  try {
    return { kind: 'created', profile: await input.createProfile() };
  } catch (err) {
    const failure = profileReferralFailure(err);
    if (failure) return { kind: 'referralRefused', failure };
    throw err;
  }
}
