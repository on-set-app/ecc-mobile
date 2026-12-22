// =============================================================================
// Referral error codes — mirrored from the backend's ErrorCodes
// (docs/referral/CONTRACT.md §4). Its own module, like auth-error-codes.ts,
// so jest reaches it without api.ts → expo-constants.
// =============================================================================

export const REFERRAL_ERROR_CODES = {
  /** 400 — POST /auth/account-type (TALENT) with the switch on and no code. */
  ReferralCodeRequired: 'REFERRAL_CODE_REQUIRED',
  /** 400 — the code can't be used; params `{ reason, pausedMessage? }`. */
  ReferralCodeInvalid: 'REFERRAL_CODE_INVALID',
  /** 400 — a disposable address, for talents while the switch is on. */
  EmailNotAllowed: 'EMAIL_NOT_ALLOWED',
} as const satisfies Record<string, string>;

export type ReferralErrorCode = (typeof REFERRAL_ERROR_CODES)[keyof typeof REFERRAL_ERROR_CODES];
