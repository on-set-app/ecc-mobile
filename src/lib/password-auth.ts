import {
  FULL_NAME_MAX_LENGTH,
  FULL_NAME_MIN_LENGTH,
  LoginEmail,
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  passwordLength,
} from '../shared/dto/auth';
import { stripInvisibleNameChars } from '../shared/dto/name';

import {
  AUTH_ERROR_CODES,
  authErrorCopyKey,
  authErrorStatus,
  isAuthError,
  retryAfterSeconds,
  weakPasswordReason,
} from './auth-error-codes';
import { oneTimeCodeIssueKey } from './one-time-code';

// =============================================================================
// Email + password forms (2026-12-17; B1 2026-12-21): Create account, Sign
// in, Forgot password and Reset password (a 6-digit code). The pure half: what each field says, and where each server
// answer is shown (under a field, or as the one form message). No React, no
// network, so jest reaches every branch.
//   * The password rule (AUTH-CONTRACT.md): 8 to 128 characters, counted as
//     characters (code points), nothing else.
//   * A wrong email or password never says which part is wrong.
// =============================================================================

export const EMAIL_PASSWORD_FIELDS = ['email', 'password'] as const;
export type EmailPasswordField = (typeof EMAIL_PASSWORD_FIELDS)[number];

/** Create account, top to bottom (the ticks are checked apart: signUpTicksIssueKey). */
export const SIGN_UP_FIELDS = ['fullName', 'email', 'password'] as const;
export type SignUpField = (typeof SIGN_UP_FIELDS)[number];

export const FORGOT_PASSWORD_FIELDS = ['email'] as const;
export type ForgotPasswordField = (typeof FORGOT_PASSWORD_FIELDS)[number];

export const RESET_PASSWORD_FIELDS = ['code', 'password'] as const;
export type ResetPasswordField = (typeof RESET_PASSWORD_FIELDS)[number];

export const AUTH_FORM_ERROR_KEYS = {
  emailRequired: 'auth.form.errors.emailRequired',
  emailInvalid: 'auth.form.errors.emailInvalid',
  passwordRequired: 'auth.form.errors.passwordRequired',
  passwordShort: 'auth.form.errors.passwordShort',
  passwordLong: 'auth.form.errors.passwordLong',
  emailInUse: 'auth.form.errors.emailInUse',
  weakPassword: 'auth.form.errors.weakPassword',
  invalidCredentials: 'auth.signIn.errors.invalidCredentials',
  ticksRequired: 'auth.signUp.errors.ticks',
  resetCodeInvalid: 'auth.reset.errors.codeInvalid',
} as const;

/** The address as the server will key it, or null when it is not one. */
export function parsedEmail(raw: string): string | null {
  const parsed = LoginEmail.safeParse(raw);
  return parsed.success ? parsed.data : null;
}

export function emailIssueKey(raw: string): string | null {
  if (raw.trim().length === 0) return AUTH_FORM_ERROR_KEYS.emailRequired;
  return parsedEmail(raw) ? null : AUTH_FORM_ERROR_KEYS.emailInvalid;
}

/**
 * The fields' maxLength. It counts UTF-16 units, so a password of emoji or
 * other astral characters can stop short of 128 characters; it is room
 * enough for 128 of them, and the rule below is the one that counts.
 */
export const PASSWORD_INPUT_MAX_LENGTH = PASSWORD_MAX_LENGTH * 2;

/** A new password (sign-up, reset): 8 to 128 characters. */
export function newPasswordIssueKey(raw: string): string | null {
  const length = passwordLength(raw);
  if (length === 0) return AUTH_FORM_ERROR_KEYS.passwordRequired;
  if (length < PASSWORD_MIN_LENGTH) return AUTH_FORM_ERROR_KEYS.passwordShort;
  return length > PASSWORD_MAX_LENGTH ? AUTH_FORM_ERROR_KEYS.passwordLong : null;
}

/**
 * The name as it is checked and sent: control and invisible-format code
 * points stripped (as SafeNameField does on the server's schema), then
 * trimmed.
 */
export function cleanFullName(raw: string): string {
  return stripInvisibleNameChars(raw).trim();
}

/** The name step's full name: 2 to 120 characters once trimmed (PATCH /me). */
export function fullNameIssue(raw: string): { key: string; params: Record<string, number> } | null {
  const length = passwordLength(cleanFullName(raw));
  if (length < FULL_NAME_MIN_LENGTH) {
    return { key: 'validation.generic.tooShort', params: { min: FULL_NAME_MIN_LENGTH } };
  }
  if (length > FULL_NAME_MAX_LENGTH) {
    return { key: 'validation.generic.tooLong', params: { max: FULL_NAME_MAX_LENGTH } };
  }
  return null;
}

/** The password on Sign in: only "type something". An old rule is the server's call. */
export function signInPasswordIssueKey(raw: string): string | null {
  return raw.length === 0 ? AUTH_FORM_ERROR_KEYS.passwordRequired : null;
}

export type FieldIssueKeys<F extends string> = Partial<Record<F, string>>;

function compact<F extends string>(entries: [F, string | null][]): FieldIssueKeys<F> {
  const out: FieldIssueKeys<F> = {};
  for (const [field, key] of entries) if (key) out[field] = key;
  return out;
}

/**
 * Create account's email and password. The name's line takes params, so the
 * screen adds it from fullNameIssue.
 */
export function signUpFormIssues(input: { email: string; password: string }): FieldIssueKeys<SignUpField> {
  return compact<SignUpField>([
    ['email', emailIssueKey(input.email)],
    ['password', newPasswordIssueKey(input.password)],
  ]);
}

/**
 * The two ticks on Create account, Terms and "I am 18 or older": both are
 * required: no account is made without them, for the email form and for
 * Apple / Google alike. Null once both are ticked.
 */
export function signUpTicksIssueKey(input: { terms: boolean; adult: boolean }): string | null {
  return input.terms && input.adult ? null : AUTH_FORM_ERROR_KEYS.ticksRequired;
}

export function signInFormIssues(input: {
  email: string;
  password: string;
}): FieldIssueKeys<EmailPasswordField> {
  return compact<EmailPasswordField>([
    ['email', emailIssueKey(input.email)],
    ['password', signInPasswordIssueKey(input.password)],
  ]);
}

/** Where a refusal is shown: under fields, and/or one form message. */
export interface AuthErrorPlacement<F extends string> {
  fields: FieldIssueKeys<F>;
  messageKey: string | null;
}

/**
 * WEAK_PASSWORD's line, by `params.reason` (B1: TOO_SHORT, TOO_LONG, BLANK);
 * the general rule when the server sent no reason this build knows.
 */
export function weakPasswordKey(error: unknown): string {
  switch (weakPasswordReason(error)) {
    case 'TOO_SHORT':
      return AUTH_FORM_ERROR_KEYS.passwordShort;
    case 'TOO_LONG':
      return AUTH_FORM_ERROR_KEYS.passwordLong;
    case 'BLANK':
      return AUTH_FORM_ERROR_KEYS.passwordRequired;
    default:
      return AUTH_FORM_ERROR_KEYS.weakPassword;
  }
}

/**
 * POST /auth/password/signup refused. `offerSignIn`: the address has an
 * account; offer Sign in with it filled in. The sign-up carries no referral
 * code any more (B1: it goes with the account type), so no referral refusal
 * can come back here.
 */
export function signUpErrorPlacement(
  error: unknown,
): AuthErrorPlacement<SignUpField> & { offerSignIn?: true } {
  if (isAuthError(error, AUTH_ERROR_CODES.EmailInUse)) {
    return { fields: { email: AUTH_FORM_ERROR_KEYS.emailInUse }, messageKey: null, offerSignIn: true };
  }
  if (isAuthError(error, AUTH_ERROR_CODES.WeakPassword)) {
    return { fields: { password: weakPasswordKey(error) }, messageKey: null };
  }
  return { fields: {}, messageKey: authErrorCopyKey(error) };
}

/**
 * POST /auth/password/login refused. Always the form message: a wrong
 * password under the password field would say the address has an account.
 */
export function signInErrorMessageKey(error: unknown): string {
  if (isAuthError(error, AUTH_ERROR_CODES.InvalidCredentials)) {
    return AUTH_FORM_ERROR_KEYS.invalidCredentials;
  }
  return authErrorCopyKey(error);
}

/**
 * What follows POST /auth/password/forgot (B1: it emails a 6-digit code).
 * The answer is 204 whether or not the address has an account, so anything
 * the server answered goes on to the code screen; only a request that never
 * got an answer, was throttled or found the server busy stays, since no
 * email can be on its way. A 429 that says how long to wait
 * (`retryAfterSeconds`) is `wait`: the countdown takes the server's time.
 */
export function forgotPasswordResult(
  error: unknown,
): { kind: 'sent' } | { kind: 'wait'; seconds: number } | { kind: 'error'; key: string } {
  if (error === null || error === undefined) return { kind: 'sent' };
  const status = authErrorStatus(error);
  const wait = status === 429 ? retryAfterSeconds(error) : null;
  if (wait !== null) return { kind: 'wait', seconds: wait };
  if (status === null || status === 429 || status >= 500) {
    return { kind: 'error', key: authErrorCopyKey(error) };
  }
  return { kind: 'sent' };
}

/** Reset password's fields before sending: the code (6 digits), the new password. */
export function resetFormIssues(input: { code: string; password: string }): FieldIssueKeys<ResetPasswordField> {
  return compact<ResetPasswordField>([
    ['code', oneTimeCodeIssueKey(input.code)],
    ['password', newPasswordIssueKey(input.password)],
  ]);
}

export type ResetErrorPlacement =
  | { kind: 'field'; field: ResetPasswordField; key: string }
  /** RESET_CODE_INVALID: under the code, with "Send a new code". */
  | { kind: 'code'; key: string }
  | { kind: 'message'; key: string };

/**
 * POST /auth/password/reset refused (B1). WEAK_PASSWORD is checked first and
 * spends no try, so the code stays usable; every code failure is one answer,
 * RESET_CODE_INVALID. ACCOUNT_LOCKED, AUTH_BUSY and the 429 limit are the
 * general lines.
 */
export function resetErrorPlacement(error: unknown): ResetErrorPlacement {
  if (isAuthError(error, AUTH_ERROR_CODES.WeakPassword)) {
    return { kind: 'field', field: 'password', key: weakPasswordKey(error) };
  }
  if (isAuthError(error, AUTH_ERROR_CODES.ResetCodeInvalid)) {
    return { kind: 'code', key: AUTH_FORM_ERROR_KEYS.resetCodeInvalid };
  }
  return { kind: 'message', key: authErrorCopyKey(error) };
}
