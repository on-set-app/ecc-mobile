import {
  FULL_NAME_MAX_LENGTH,
  FULL_NAME_MIN_LENGTH,
  LoginEmail,
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  passwordLength,
} from '../shared/dto/auth';

import {
  AUTH_ERROR_CODES,
  authErrorCopyKey,
  authErrorParams,
  authErrorStatus,
  isAuthError,
} from './auth-error-codes';
import { referralFailureFromError, type ReferralFailure } from './referral-signup';

// =============================================================================
// Email + password forms (2026-12-17): Sign up with email, Sign in, Set a new
// password. The pure half: what each field says, and where each server
// answer is shown (under a field, or as the one form message). No React, no
// network, so jest reaches every branch.
//   * The password rule (AUTH-CONTRACT.md): 8 to 128 characters, counted as
//     characters (code points), nothing else.
//   * A wrong email or password never says which part is wrong.
// =============================================================================

export const EMAIL_PASSWORD_FIELDS = ['email', 'password'] as const;
export type EmailPasswordField = (typeof EMAIL_PASSWORD_FIELDS)[number];

export const RESET_PASSWORD_FIELDS = ['password'] as const;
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
  passwordNotSet: 'auth.signIn.errors.passwordNotSet',
  passwordNotSetApple: 'auth.signIn.errors.passwordNotSetApple',
  passwordNotSetGoogle: 'auth.signIn.errors.passwordNotSetGoogle',
  askEmailForReset: 'auth.forgot.askEmail',
  resetLinkSent: 'auth.forgot.sent',
  resetExpired: 'auth.reset.errors.expired',
  resetInvalid: 'auth.reset.errors.invalid',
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

/** The name step's full name: 2 to 120 characters once trimmed (PATCH /me). */
export function fullNameIssue(raw: string): { key: string; params: Record<string, number> } | null {
  const length = passwordLength(raw.trim());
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

export function signUpFormIssues(input: {
  email: string;
  password: string;
}): FieldIssueKeys<EmailPasswordField> {
  return compact<EmailPasswordField>([
    ['email', emailIssueKey(input.email)],
    ['password', newPasswordIssueKey(input.password)],
  ]);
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

export type SignUpErrorPlacement =
  | ({ kind: 'form' } & AuthErrorPlacement<EmailPasswordField>)
  /** The referral code was refused: the join screen's field says why. */
  | { kind: 'referral'; failure: ReferralFailure };

/** POST /auth/password/signup refused. */
export function signUpErrorPlacement(error: unknown): SignUpErrorPlacement {
  if (isAuthError(error, AUTH_ERROR_CODES.EmailInUse)) {
    return { kind: 'form', fields: { email: AUTH_FORM_ERROR_KEYS.emailInUse }, messageKey: null };
  }
  if (isAuthError(error, AUTH_ERROR_CODES.WeakPassword)) {
    return {
      kind: 'form',
      fields: { password: AUTH_FORM_ERROR_KEYS.weakPassword },
      messageKey: null,
    };
  }
  const failure = referralFailureFromError(error);
  if (failure) return { kind: 'referral', failure };
  return { kind: 'form', fields: {}, messageKey: authErrorCopyKey(error) };
}

/**
 * POST /auth/password/login refused. Always the form message: a wrong
 * password under the password field would say the address has an account.
 */
export function signInErrorMessageKey(error: unknown): string {
  if (isAuthError(error, AUTH_ERROR_CODES.InvalidCredentials)) {
    return AUTH_FORM_ERROR_KEYS.invalidCredentials;
  }
  if (isAuthError(error, AUTH_ERROR_CODES.PasswordNotSet)) return passwordNotSetKey(error);
  return authErrorCopyKey(error);
}

/**
 * PASSWORD_NOT_SET names the way in when the server lists exactly one
 * provider (params.providers, e.g. ["APPLE"]); otherwise the general line.
 */
function passwordNotSetKey(error: unknown): string {
  const providers = authErrorParams(error)?.providers;
  if (Array.isArray(providers) && providers.length === 1) {
    if (providers[0] === 'APPLE') return AUTH_FORM_ERROR_KEYS.passwordNotSetApple;
    if (providers[0] === 'GOOGLE') return AUTH_FORM_ERROR_KEYS.passwordNotSetGoogle;
  }
  return AUTH_FORM_ERROR_KEYS.passwordNotSet;
}

export type ForgotPasswordStep =
  | { kind: 'send'; email: string }
  /** No usable address typed: say so under the email field. */
  | { kind: 'askEmail'; fieldKey: string };

/** "Forgot password?" uses the address typed above it, or asks for one. */
export function forgotPasswordStep(rawEmail: string): ForgotPasswordStep {
  const email = parsedEmail(rawEmail);
  if (email) return { kind: 'send', email };
  const issue = emailIssueKey(rawEmail);
  return {
    kind: 'askEmail',
    fieldKey: issue === AUTH_FORM_ERROR_KEYS.emailInvalid ? issue : AUTH_FORM_ERROR_KEYS.askEmailForReset,
  };
}

/**
 * What follows POST /auth/password/forgot. The line is neutral whether or not
 * the address has an account; only a request that never got an answer (or
 * was throttled) says something else, since no email can be on its way.
 */
export function forgotPasswordResult(
  error: unknown,
): { tone: 'notice'; key: string } | { tone: 'error'; key: string } {
  if (error === null || error === undefined) {
    return { tone: 'notice', key: AUTH_FORM_ERROR_KEYS.resetLinkSent };
  }
  const status = authErrorStatus(error);
  if (status === null || status === 429 || status >= 500) {
    return { tone: 'error', key: authErrorCopyKey(error) };
  }
  return { tone: 'notice', key: AUTH_FORM_ERROR_KEYS.resetLinkSent };
}

export type ResetErrorPlacement =
  | { kind: 'field'; field: ResetPasswordField; key: string }
  /** The link itself is no good: a new one is asked for from Sign in. */
  | { kind: 'link'; key: string }
  | { kind: 'message'; key: string };

/** POST /auth/password/reset refused (confirmed: every error is a 400). */
export function resetErrorPlacement(error: unknown): ResetErrorPlacement {
  if (isAuthError(error, AUTH_ERROR_CODES.WeakPassword)) {
    return { kind: 'field', field: 'password', key: AUTH_FORM_ERROR_KEYS.weakPassword };
  }
  if (isAuthError(error, AUTH_ERROR_CODES.ResetTokenExpired)) {
    return { kind: 'link', key: AUTH_FORM_ERROR_KEYS.resetExpired };
  }
  if (isAuthError(error, AUTH_ERROR_CODES.ResetTokenInvalid)) {
    return { kind: 'link', key: AUTH_FORM_ERROR_KEYS.resetInvalid };
  }
  return { kind: 'message', key: authErrorCopyKey(error) };
}
