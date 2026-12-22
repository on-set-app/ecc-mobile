import type { AccountTypeChoice } from '../shared/dto/auth';

import { AUTH_ERROR_CODES, authErrorCopyKey, isAuthError, retryAfterSeconds } from './auth-error-codes';
import { referralFailureFromError, type ReferralFailure } from './referral-signup';
import { RESEND_COOLDOWN_SECONDS } from './resend-cooldown';

// =============================================================================
// After sign-up (B1): Verify your email and Choose your account — where each
// server answer is shown. Pure, so jest reaches every branch; the screens
// (app/verify-email.tsx, app/role.tsx) carry it out. Errors sit under the
// field or above the button, never in a toast.
// =============================================================================

export const VERIFY_EMAIL_KEYS = {
  invalid: 'auth.verify.errors.invalid',
  expired: 'auth.verify.errors.expired',
  used: 'auth.verify.errors.used',
} as const;

export type VerifySendOutcome =
  | { kind: 'sent' }
  /** 409 EMAIL_ALREADY_VERIFIED: nothing to do; read the account again and go on. */
  | { kind: 'alreadyVerified' }
  /** 429 OTP_RESEND_COOLDOWN: a code went out moments ago; wait this long. */
  | { kind: 'cooldown'; seconds: number }
  /** 429 OTP_TOO_MANY_ATTEMPTS with retryAfterSeconds: the send limit; no new code until then. */
  | { kind: 'limited'; seconds: number }
  | { kind: 'message'; key: string };

/** POST /auth/email/verify/send answered (null: 204, sent). */
export function verifySendOutcome(error: unknown): VerifySendOutcome {
  if (error === null || error === undefined) return { kind: 'sent' };
  if (isAuthError(error, AUTH_ERROR_CODES.EmailAlreadyVerified)) return { kind: 'alreadyVerified' };
  if (isAuthError(error, AUTH_ERROR_CODES.OtpResendCooldown)) {
    return { kind: 'cooldown', seconds: retryAfterSeconds(error) ?? RESEND_COOLDOWN_SECONDS };
  }
  const limit = isAuthError(error, AUTH_ERROR_CODES.OtpTooManyAttempts) ? retryAfterSeconds(error) : null;
  if (limit !== null) return { kind: 'limited', seconds: limit };
  return { kind: 'message', key: authErrorCopyKey(error) };
}

export type VerifyCheckPlacement =
  /** Under the code; `offerResend`: this code can't work any more, ask for a new one. */
  | { kind: 'code'; key: string; offerResend: boolean }
  | { kind: 'message'; key: string };

/**
 * POST /auth/email/verify refused. OTP_TOO_MANY_ATTEMPTS without
 * `retryAfterSeconds` is five wrong tries (the code is deleted: ask for a
 * new one); with it, the 429 limit, which is the general line.
 */
export function verifyCheckPlacement(error: unknown): VerifyCheckPlacement {
  if (isAuthError(error, AUTH_ERROR_CODES.OtpInvalid)) {
    return { kind: 'code', key: VERIFY_EMAIL_KEYS.invalid, offerResend: false };
  }
  if (isAuthError(error, AUTH_ERROR_CODES.OtpExpired)) {
    return { kind: 'code', key: VERIFY_EMAIL_KEYS.expired, offerResend: true };
  }
  if (isAuthError(error, AUTH_ERROR_CODES.OtpTooManyAttempts) && retryAfterSeconds(error) === null) {
    return { kind: 'code', key: VERIFY_EMAIL_KEYS.used, offerResend: true };
  }
  return { kind: 'message', key: authErrorCopyKey(error) };
}

// -----------------------------------------------------------------------------
// Choose your account.
// -----------------------------------------------------------------------------

export interface AccountTypeChoiceRow {
  readonly type: AccountTypeChoice;
  readonly available: boolean;
}

/**
 * The three types, in the order they are offered. Parent / guardian opens
 * only while the server's guardian switch is on (B7, GET /public/features);
 * with it off (production until a safety and legal check) the row is drawn
 * disabled with "Coming soon" and never sent, as before.
 */
export function accountTypeChoices(guardianMinors: boolean): readonly AccountTypeChoiceRow[] {
  return [
    { type: 'TALENT', available: true },
    { type: 'PRODUCER', available: true },
    { type: 'GUARDIAN', available: guardianMinors },
  ];
}

export const ACCOUNT_TYPE_UNAVAILABLE_KEY = 'auth.accountType.errors.unavailable';

export type AccountTypeOutcome =
  /** 409 ACCOUNT_TYPE_ALREADY_SET: the account has a type; refresh the session to read it. */
  | { kind: 'alreadySet' }
  /**
   * 403 ACCOUNT_TYPE_UNAVAILABLE: the guardian switch went off. The option
   * closes, the switches are read again, and a calm line says so.
   */
  | { kind: 'unavailable'; key: string }
  /** A talent's referral code was refused: the field shows (and says why). */
  | { kind: 'referral'; failure: ReferralFailure }
  | { kind: 'message'; key: string };

/** POST /auth/account-type refused. */
export function accountTypeOutcome(error: unknown, type: AccountTypeChoice): AccountTypeOutcome {
  if (isAuthError(error, AUTH_ERROR_CODES.AccountTypeAlreadySet)) return { kind: 'alreadySet' };
  if (isAuthError(error, AUTH_ERROR_CODES.AccountTypeUnavailable)) {
    return { kind: 'unavailable', key: ACCOUNT_TYPE_UNAVAILABLE_KEY };
  }
  const failure = type === 'TALENT' ? referralFailureFromError(error) : null;
  if (failure) return { kind: 'referral', failure };
  return { kind: 'message', key: authErrorCopyKey(error) };
}
