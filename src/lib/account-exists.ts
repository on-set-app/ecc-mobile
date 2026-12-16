import type { OtpVerifyInput } from '../shared/dto/auth';
import { Roles } from '../shared/enums';
import { AUTH_ERROR_CODES, authErrorCopyKey, isAuthError } from './auth-error-codes';

// =============================================================================
// ACCOUNT_EXISTS (round 4, A1) — sign-up with an email that already has a
// finished account. SET1-CONTRACT.md §A1: OTP verify with a `signup` block
// answers 409 `ACCOUNT_EXISTS`, `params: { role: 'TALENT' | 'PRODUCER' }`,
// the code is NOT consumed, and the same code without the block signs in.
// -----------------------------------------------------------------------------
// The state logic of the sheet lives here so jest can reach it; the sheet
// itself is in src/screens/auth/useAuthCompletion.ts (shared by the code
// screen and the name step). Since round 4 set 2 the first verify carries no
// `signup` block, so an existing account signs in there — from Sign up as
// well as Sign in. This is the safety net for a race: the address got an
// account between the two verifies. What "Sign in"
// does to the sign-up draft is `signInCompletionPlan` in signup-flow.ts (a
// plain sign-in drops it and never confirms the picked role).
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
