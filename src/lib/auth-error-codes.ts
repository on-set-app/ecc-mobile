// =============================================================================
// Auth error codes — mirrored from the backend's ErrorCodes, plus the copy
// key each one shows. The email-code (OTP) codes went with the code screens
// (2026-12-17); the server still sends them to old builds. Its own module so jest can reach
// it: auth-client pulls in api.ts → expo-constants, which jest cannot
// transform. Errors are matched structurally for the same reason.
// =============================================================================

export const AUTH_ERROR_CODES = {
  AccountLocked: 'ACCOUNT_LOCKED',
  AdminAuthRequired: 'ADMIN_AUTH_REQUIRED',
  /** 409 — PUT /me/phone: the number is on another account. */
  PhoneInUse: 'PHONE_IN_USE',
  // ---------------------------------------------------------------------------
  // Password, Apple and Google sign-in (AUTH-CONTRACT.md, 2026-12-17).
  // ---------------------------------------------------------------------------
  /** 409 — POST /auth/password/signup: the address already has an account. */
  EmailInUse: 'EMAIL_IN_USE',
  /** 400 — sign-up or reset: the password breaks the rule (8+ characters). */
  WeakPassword: 'WEAK_PASSWORD',
  /**
   * 401 — POST /auth/password/login: wrong email or password, or an account
   * with no password yet (never says which).
   */
  InvalidCredentials: 'INVALID_CREDENTIALS',
  /** 503 — POST /auth/apple or /auth/google while the server's Apple / Google ids are unset. */
  AuthProviderNotConfigured: 'AUTH_PROVIDER_NOT_CONFIGURED',
  /**
   * 409 — POST /auth/apple or /auth/google, sign-up: the provider has not
   * verified the account's email (Google: only @gmail.com, or a Workspace
   * account whose hd matches the domain), or the token carries none.
   */
  SocialEmailUnverified: 'SOCIAL_EMAIL_UNVERIFIED',
  /** 401 — POST /auth/apple or /auth/google: the provider's token failed the server's checks. */
  SocialTokenInvalid: 'SOCIAL_TOKEN_INVALID',
  /** 503 — the password endpoints (signup, login, forgot, reset) are overloaded: retry soon. */
  AuthBusy: 'AUTH_BUSY',
  /** 404 — POST /auth/apple or /auth/google, sign-in: no account for that Apple ID / Google account. */
  AccountNotFound: 'ACCOUNT_NOT_FOUND',
  // ---------------------------------------------------------------------------
  // B1: reset and verification by a 6-digit code, the account type after
  // sign-up.
  // ---------------------------------------------------------------------------
  /** 400 — POST /auth/password/reset: any code failure (one answer on purpose). */
  ResetCodeInvalid: 'RESET_CODE_INVALID',
  /** 409 — POST /auth/email/verify/send: nothing to verify. */
  EmailAlreadyVerified: 'EMAIL_ALREADY_VERIFIED',
  /** 429 — POST /auth/email/verify/send within 30 s of the last send; `params.retryAfterSeconds`. */
  OtpResendCooldown: 'OTP_RESEND_COOLDOWN',
  /** 400 — POST /auth/email/verify: wrong code (or the address's wrong-code budget is spent). */
  OtpInvalid: 'OTP_INVALID',
  /** 400 — POST /auth/email/verify: no live code; ask for a new one. */
  OtpExpired: 'OTP_EXPIRED',
  /**
   * 429 — without `params.retryAfterSeconds`: five wrong tries, the code is
   * gone (ask for a new one). With it: the auth rate limit ("429 limit").
   */
  OtpTooManyAttempts: 'OTP_TOO_MANY_ATTEMPTS',
  /** 403 — any route that needs a type, for an account that has none yet. */
  AccountTypeRequired: 'ACCOUNT_TYPE_REQUIRED',
  /** 409 — POST /auth/account-type: the account already has another type; `params.type`. */
  AccountTypeAlreadySet: 'ACCOUNT_TYPE_ALREADY_SET',
  /** 403 — POST /auth/account-type GUARDIAN while that type is switched off. */
  AccountTypeUnavailable: 'ACCOUNT_TYPE_UNAVAILABLE',
} as const satisfies Record<string, string>;

export type AuthErrorCode = (typeof AUTH_ERROR_CODES)[keyof typeof AUTH_ERROR_CODES];

interface StatusError {
  status: number;
  code?: string;
  params?: Record<string, unknown>;
}

function asStatusError(value: unknown): StatusError | null {
  if (typeof value !== 'object' || value === null) return null;
  const e = value as Record<string, unknown>;
  return typeof e.status === 'number' ? (e as unknown as StatusError) : null;
}

export function isAuthError(value: unknown, code: AuthErrorCode): boolean {
  return asStatusError(value)?.code === code;
}

/**
 * `params.retryAfterSeconds` of a 429, or null when the server sent none
 * (OTP_TOO_MANY_ATTEMPTS without it means the code is used up, not a wait).
 */
export function retryAfterSeconds(value: unknown): number | null {
  const seconds = asStatusError(value)?.params?.retryAfterSeconds;
  return typeof seconds === 'number' && Number.isFinite(seconds) && seconds > 0 ? Math.ceil(seconds) : null;
}

/** `params.reason` of a WEAK_PASSWORD (B1: TOO_SHORT, TOO_LONG, BLANK), or null. */
export function weakPasswordReason(value: unknown): string | null {
  const reason = asStatusError(value)?.params?.reason;
  return typeof reason === 'string' ? reason : null;
}

/** HTTP status of a failed request, or null when it never reached the server. */
export function authErrorStatus(value: unknown): number | null {
  const status = asStatusError(value)?.status;
  return status === undefined || status === 0 ? null : status;
}

const TOO_MANY_REQUESTS_STATUS = 429;

/**
 * i18n key for a failed auth request that no field explains: offline,
 * throttled, busy (503 AUTH_BUSY: try again), a locked or admin account, or
 * anything else.
 */
export function authErrorCopyKey(value: unknown): string {
  const e = asStatusError(value);
  if (!e || e.status === 0) return 'auth.errors.network';
  switch (e.code) {
    case AUTH_ERROR_CODES.AccountLocked:
      return 'auth.errors.locked';
    case AUTH_ERROR_CODES.AdminAuthRequired:
      return 'auth.errors.adminOnly';
    case AUTH_ERROR_CODES.AuthBusy:
      return 'auth.errors.busy';
    default:
      // ThrottlerGuard 429s arrive without the domain-error envelope.
      return e.status === TOO_MANY_REQUESTS_STATUS ? 'auth.errors.tooMany' : 'auth.errors.generic';
  }
}

/** Status of a request the server refused for its shape (Zod / ValidationPipe). */
const BAD_REQUEST_STATUS = 400;

/**
 * Where a failed PUT /me/phone is shown. Only what the user can fix by
 * editing the number goes under the phone field (taken, or refused as not a
 * valid number); a held server error there would otherwise read as "change
 * this" when the fix is "try again". Everything else (no network, a server
 * failure) is a one-off: a message, and Continue stays a plain retry.
 */
export function phoneSaveErrorPlacement(
  value: unknown,
): { readonly field: string } | { readonly message: string } {
  const e = asStatusError(value);
  if (e?.code === AUTH_ERROR_CODES.PhoneInUse) return { field: 'auth.phoneInUse' };
  if (e?.status === BAD_REQUEST_STATUS) return { field: 'validation.phone.invalidFormat' };
  return { message: 'auth.phoneSaveFailed' };
}
