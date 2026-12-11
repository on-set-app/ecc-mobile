import type { OtpVerifyInput } from '../shared/dto/auth';
import { Roles } from '../shared/enums';
import { AUTH_ERROR_CODES, authErrorCopyKey, isAuthError } from './auth-error-codes';

// =============================================================================
// ACCOUNT_EXISTS (round 4, A1) — sign-up with an email that already has a
// finished account. SET1-CONTRACT.md §A1: OTP verify with a `signup` block
// answers 409 `ACCOUNT_EXISTS`, `params: { role: 'TALENT' | 'PRODUCER' }`,
// the code is NOT consumed, and the same code without the block signs in.
// -----------------------------------------------------------------------------
// The state logic of the sheet lives here so jest can reach it; the verify
// screen only renders the result.
// =============================================================================

/** The account kinds the sheet can name. */
export type ExistingAccountRole = typeof Roles.TALENT | typeof Roles.PRODUCER;

export interface AccountExistsState {
  /** `null` when the server sent no role, or one this build does not know. */
  role: ExistingAccountRole | null;
}

/** The sheet's state for a failed verify, or `null` when it is another error. */
export function accountExistsFromError(value: unknown): AccountExistsState | null {
  if (!isAuthError(value, AUTH_ERROR_CODES.AccountExists)) return null;
  const role = (value as { params?: Record<string, unknown> | null }).params?.role;
  return { role: role === Roles.TALENT || role === Roles.PRODUCER ? role : null };
}

const TITLE_KEY = 'auth.accountExists.title';

const ROLE_MESSAGE_KEYS: Record<ExistingAccountRole, string> = {
  [Roles.TALENT]: 'auth.accountExists.talent',
  [Roles.PRODUCER]: 'auth.accountExists.producer',
};

/** i18n keys of the sheet; no message when the role is unknown. */
export function accountExistsCopy(state: AccountExistsState): {
  titleKey: string;
  messageKey: string | null;
} {
  return { titleKey: TITLE_KEY, messageKey: state.role ? ROLE_MESSAGE_KEYS[state.role] : null };
}

/** "Sign in": the same code again, as a plain login. Never a `signup` block. */
export function signInRetryInput(email: string, code: string): OtpVerifyInput {
  return { email, code };
}

export const ACCOUNT_EXISTS_CHOICES = {
  SignIn: 'signIn',
  UseAnotherEmail: 'useAnotherEmail',
} as const;

export type AccountExistsChoice =
  (typeof ACCOUNT_EXISTS_CHOICES)[keyof typeof ACCOUNT_EXISTS_CHOICES];

export interface SignupDraftPlan {
  /** Drop the pre-auth funnel (name, stage name, account choice, categories, skills). */
  clearFunnel: boolean;
  /** Drop the role card picked on Welcome. */
  clearPrelaunchRole: boolean;
  /** Whether verify may confirm the Welcome role card on the account. */
  applyPrelaunchRole: boolean;
}

/**
 * What happens to the sign-up draft after each choice.
 *
 * Sign in: the draft was written for an account that will not be created, so
 * all of it goes, and the Welcome role card is never confirmed on the
 * existing account (if that account somehow has no confirmed role, the user
 * picks one on /role like any other sign-in).
 *
 * Use another email: the user is still signing up, so the name, role card,
 * categories and skills stay; only the address changes.
 */
export function draftPlanAfterAccountExists(choice: AccountExistsChoice): SignupDraftPlan {
  const signIn = choice === ACCOUNT_EXISTS_CHOICES.SignIn;
  return { clearFunnel: signIn, clearPrelaunchRole: signIn, applyPrelaunchRole: !signIn };
}

/** The failures after which the typed code can never work again. */
const DEAD_CODE_ERRORS = [
  AUTH_ERROR_CODES.OtpInvalid,
  AUTH_ERROR_CODES.OtpExpired,
  AUTH_ERROR_CODES.OtpTooManyAttempts,
] as const;

/**
 * A failed "Sign in" retry: the line to show under the code boxes, and
 * whether the code is dead. A network or server failure keeps the code,
 * since it is still valid and Confirm can try again.
 */
export function signInRetryFailure(value: unknown): { errorKey: string; clearCode: boolean } {
  return {
    errorKey: authErrorCopyKey(value),
    clearCode: DEAD_CODE_ERRORS.some((code) => isAuthError(value, code)),
  };
}
