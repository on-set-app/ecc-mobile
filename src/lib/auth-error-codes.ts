// =============================================================================
// Auth error codes — mirrored from the backend's ErrorCodes (2026-11-02 email
// login), plus the copy key each one shows. Its own module so jest can reach
// it: auth-client pulls in api.ts → expo-constants, which jest cannot
// transform. Errors are matched structurally for the same reason.
// =============================================================================

export const AUTH_ERROR_CODES = {
  OtpInvalid: 'OTP_INVALID',
  OtpExpired: 'OTP_EXPIRED',
  OtpTooManyAttempts: 'OTP_TOO_MANY_ATTEMPTS',
  /** 429 — a code was sent moments ago; params.retryAfterSeconds. */
  OtpResendCooldown: 'OTP_RESEND_COOLDOWN',
  /** 409 — right code, no account for this email; collect name + consent. */
  SignupRequired: 'SIGNUP_REQUIRED',
  /**
   * 409 — right code + a signup block, but the email already has a finished
   * account; params.role is that account's role. The code stays valid.
   */
  AccountExists: 'ACCOUNT_EXISTS',
  AccountLocked: 'ACCOUNT_LOCKED',
  AdminAuthRequired: 'ADMIN_AUTH_REQUIRED',
  /** 409 — PUT /me/phone: the number is on another account. */
  PhoneInUse: 'PHONE_IN_USE',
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

/** i18n key for a failed request/verify/resend. */
export function authErrorCopyKey(value: unknown): string {
  const e = asStatusError(value);
  if (!e || e.status === 0) return 'auth.errors.network';
  switch (e.code) {
    case AUTH_ERROR_CODES.OtpInvalid:
      return 'auth.verify.invalid';
    case AUTH_ERROR_CODES.OtpExpired:
      return 'auth.verify.expired';
    case AUTH_ERROR_CODES.AccountLocked:
      return 'auth.verify.locked';
    case AUTH_ERROR_CODES.AdminAuthRequired:
      return 'auth.verify.adminOnly';
    case AUTH_ERROR_CODES.OtpResendCooldown:
      return 'auth.errors.cooldown';
    case AUTH_ERROR_CODES.AccountExists:
      // The verify screen shows a sheet instead; this is the fallback line.
      return 'auth.accountExists.title';
    case AUTH_ERROR_CODES.OtpTooManyAttempts:
      return 'auth.errors.tooMany';
    default:
      // ThrottlerGuard 429s arrive without the domain-error envelope.
      return e.status === 429 ? 'auth.errors.tooMany' : 'auth.errors.generic';
  }
}

/** Seconds the server asked us to wait, when it said. */
export function retryAfterSeconds(value: unknown): number | null {
  const raw = asStatusError(value)?.params?.retryAfterSeconds;
  return typeof raw === 'number' && Number.isFinite(raw) && raw > 0 ? Math.ceil(raw) : null;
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
