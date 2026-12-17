import type { TokenPair } from '../shared/dto/auth';
import { Roles } from '../shared/enums';

import { AUTH_ERROR_CODES, authErrorCopyKey, authErrorStatus, isAuthError } from './auth-error-codes';
import {
  AUTH_NOTICES,
  AUTH_ROUTES,
  JOIN_ROLES,
  LEGACY_AUTH_ROUTES,
  LEGACY_SIGN_IN_INTENT,
  SIGNED_OUT_ENTRY_ROUTE,
  type AuthNotice,
  type JoinRole,
} from './auth-routes';
import { referralFailureFromError, type ReferralFailure } from './referral-signup';
import type { SignupRole } from './signup-flow';

// =============================================================================
// After a sign-up or sign-in answers (2026-12-17): where the user goes, and
// what a refusal of an Apple or Google sign-in means. Pure, so jest reaches
// every branch; src/screens/auth/useAuthFinish.ts carries it out.
// =============================================================================

export const POST_AUTH_DESTINATIONS = {
  /** The name step, then the role's onboarding (through the root gate). */
  Name: 'name',
  /** The root gate: home, onboarding or /role, as for any signed-in launch. */
  App: 'app',
} as const;

export type PostAuthDestination = (typeof POST_AUTH_DESTINATIONS)[keyof typeof POST_AUTH_DESTINATIONS];

/**
 * The name step follows when this call created the account (`isNewUser`),
 * or when the account has no name yet — someone who quit before the name
 * step comes back with `isNewUser: false` and no name. An existing account
 * with a name goes into the app, also from a sign-up button (an Apple or
 * Google sign-up for an existing account signs it in).
 *
 * `user.fullName` is proposed: while the server does not send it (undefined),
 * only `isNewUser` decides, and a server that sends neither leaves the
 * password sign-up (which only succeeds by creating an account) as the one
 * case that is known to be new.
 */
export function postAuthDestination(input: {
  pair: Pick<TokenPair, 'isNewUser'> & { user: Pick<TokenPair['user'], 'fullName'> };
  /** This call was POST /auth/password/signup. */
  passwordSignUp?: boolean;
}): PostAuthDestination {
  const { isNewUser } = input.pair;
  const { fullName } = input.pair.user;
  if (isNewUser === true) return POST_AUTH_DESTINATIONS.Name;
  if (fullName === null || (typeof fullName === 'string' && fullName.trim() === '')) {
    return POST_AUTH_DESTINATIONS.Name;
  }
  if (isNewUser === undefined && fullName === undefined && input.passwordSignUp) {
    return POST_AUTH_DESTINATIONS.Name;
  }
  return POST_AUTH_DESTINATIONS.App;
}

/** The join and email sign-up screens' `role` param, or null for anything else. */
export function signupRoleFromParam(value: unknown): SignupRole | null {
  if (value === JOIN_ROLES.Talent) return Roles.TALENT;
  if (value === JOIN_ROLES.Producer) return Roles.PRODUCER;
  return null;
}

export function joinRoleParam(role: SignupRole): JoinRole {
  return role === Roles.PRODUCER ? JOIN_ROLES.Producer : JOIN_ROLES.Talent;
}

/** A `notice` param the screen knows, or null. */
export function authNoticeFromParam(value: unknown, allowed: readonly AuthNotice[]): AuthNotice | null {
  return typeof value === 'string' && (allowed as readonly string[]).includes(value)
    ? (value as AuthNotice)
    : null;
}

export const AUTH_NOTICE_COPY: Record<AuthNotice, { key: string; tone: 'notice' | 'danger' }> = {
  [AUTH_NOTICES.NoAccount]: { key: 'auth.welcome.noAccount', tone: 'notice' },
  [AUTH_NOTICES.PasswordReset]: { key: 'auth.notices.passwordReset', tone: 'notice' },
  [AUTH_NOTICES.ResetLinkInvalid]: { key: 'auth.notices.resetLinkInvalid', tone: 'danger' },
};

export type SocialAuthOutcome =
  /** Sign-in with no account: Welcome, saying so. */
  | { kind: 'noAccount' }
  /** The talent's referral code was refused: the join screen's field says why. */
  | { kind: 'referral'; failure: ReferralFailure }
  /** Anything else: the form message. */
  | { kind: 'message'; key: string };

/** POST /auth/apple or /auth/google refused. */
export function socialAuthOutcome(error: unknown): SocialAuthOutcome {
  if (isAuthError(error, AUTH_ERROR_CODES.AccountNotFound)) return { kind: 'noAccount' };
  const failure = referralFailureFromError(error);
  if (failure) return { kind: 'referral', failure };
  return { kind: 'message', key: authErrorCopyKey(error) };
}

/** HTTP statuses that mean "the server has no such endpoint (yet)". */
const ENDPOINT_MISSING_STATUSES: readonly number[] = [404, 405, 501];

/**
 * PATCH /me {fullName} (proposed) failed on the name step. While the server
 * has no such endpoint the step must not trap every new user, so a missing
 * endpoint lets them on (the name stays in the sign-up draft, which the
 * talent's profile wizard reads); anything else is shown and retried.
 */
export function nameSaveOutcome(error: unknown): 'continue' | 'retry' {
  const status = authErrorStatus(error);
  return status !== null && ENDPOINT_MISSING_STATUSES.includes(status) ? 'continue' : 'retry';
}

/**
 * Where a retired route sends an old link or a flow left half-way in the
 * previous build: a sign-in to Sign in, everything else to Welcome (whose
 * Join buttons replace the account-type step). An address an old link
 * carried is kept for the Sign in email field.
 */
export function legacyAuthRedirect(input: {
  route: (typeof LEGACY_AUTH_ROUTES)[keyof typeof LEGACY_AUTH_ROUTES];
  intent?: unknown;
  email?: unknown;
}): { pathname: string; params?: { email: string } } {
  const signIn =
    input.route === LEGACY_AUTH_ROUTES.Login ||
    ((input.route === LEGACY_AUTH_ROUTES.Email || input.route === LEGACY_AUTH_ROUTES.Verify) &&
      input.intent === LEGACY_SIGN_IN_INTENT);
  if (!signIn) return { pathname: SIGNED_OUT_ENTRY_ROUTE };
  const email = typeof input.email === 'string' ? input.email.trim() : '';
  return email
    ? { pathname: AUTH_ROUTES.SignIn, params: { email } }
    : { pathname: AUTH_ROUTES.SignIn };
}
