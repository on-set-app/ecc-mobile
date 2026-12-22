import type { TokenPair } from '../shared/dto/auth';
import { Roles } from '../shared/enums';

import { AUTH_ERROR_CODES, authErrorCopyKey, authErrorStatus, isAuthError } from './auth-error-codes';
import {
  AUTH_NOTICES,
  AUTH_ROUTES,
  LEGACY_AUTH_ROUTES,
  LEGACY_SIGN_IN_INTENT,
  SIGNED_OUT_ENTRY_ROUTE,
  type AuthNotice,
} from './auth-routes';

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
 * The name step follows when this call created the account (`isNewAccount`),
 * or when the account has no name yet (`user.fullName` null or empty) —
 * someone who quit before the name step comes back with `isNewAccount: false`
 * and no name. An existing account with a name goes into the app, also from
 * a sign-up button (an Apple or Google sign-up for an existing account signs
 * it in).
 *
 * A server older than the contract may send neither field: then only the
 * password sign-up (which succeeds only by creating an account) is known to
 * be new.
 */
export function postAuthDestination(input: {
  pair: Pick<TokenPair, 'isNewAccount'> & { user: Pick<TokenPair['user'], 'fullName'> };
  /** This call was POST /auth/password/signup. */
  passwordSignUp?: boolean;
}): PostAuthDestination {
  const { isNewAccount } = input.pair;
  const { fullName } = input.pair.user;
  if (isNewAccount === true) return POST_AUTH_DESTINATIONS.Name;
  if (accountHasNoName(input.pair.user)) return POST_AUTH_DESTINATIONS.Name;
  if (isNewAccount === undefined && fullName === undefined && input.passwordSignUp) {
    return POST_AUTH_DESTINATIONS.Name;
  }
  return POST_AUTH_DESTINATIONS.App;
}

/**
 * The account has no name yet: `fullName` null or blank. An absent field (a
 * session stored by an earlier build, an older server) is not "no name".
 * The root gate (app/index.tsx) sends such a session to the name step, so
 * closing the app there does not skip it for good.
 */
export function accountHasNoName(user: Pick<TokenPair['user'], 'fullName'>): boolean {
  const { fullName } = user;
  return fullName === null || (typeof fullName === 'string' && fullName.trim() === '');
}

/**
 * The pair as stored when the name step follows: a name the server did not
 * send is recorded as null, so the gate reopens the step after a restart.
 * The step writes the name once it is saved (setSessionFullName).
 */
export function pairForStorage(pair: TokenPair, destination: PostAuthDestination): TokenPair {
  if (destination !== POST_AUTH_DESTINATIONS.Name || pair.user.fullName !== undefined) return pair;
  return { ...pair, user: { ...pair.user, fullName: null } };
}

/**
 * What a fresh session clears on the device. The invite link's code and the
 * sign-up draft (which holds the referral field) stay while the type is not
 * chosen: Choose your account sends the code with Talent (B1). Once
 * confirmed they belong to nobody.
 */
export function postAuthCleanup(user: Pick<TokenPair['user'], 'role' | 'roleConfirmed'>): {
  clearPendingInvite: boolean;
  clearFunnel: boolean;
} {
  return {
    clearPendingInvite: user.roleConfirmed && user.role === Roles.TALENT,
    clearFunnel: user.roleConfirmed,
  };
}

/**
 * Which name step to draw: the talent's (subtitle, stage name), the
 * producer's, or — while the role is not confirmed (/role decides it next) —
 * a neutral one with neither.
 */
export function nameStepVariant(
  user: Pick<TokenPair['user'], 'role' | 'roleConfirmed'>,
): 'talent' | 'producer' | 'neutral' {
  if (!user.roleConfirmed) return 'neutral';
  if (user.role === Roles.PRODUCER) return 'producer';
  if (user.role === Roles.TALENT) return 'talent';
  return 'neutral';
}

/** Where the root gate (app/index.tsx) sends a signed-in session, before its profile. */
export const SIGNED_IN_STEPS = {
  /** No name yet (an Apple / Google sign-up without one, or a name not saved). */
  Name: 'name',
  /** B1: no type yet (`roleConfirmed: false`): Choose your account. */
  AccountType: 'accountType',
  /** B1: a password sign-up on this device, address not verified yet. */
  VerifyEmail: 'verifyEmail',
  /** The profile setup or home, as before. */
  Profile: 'profile',
} as const;

export type SignedInStep = (typeof SIGNED_IN_STEPS)[keyof typeof SIGNED_IN_STEPS];

/**
 * The order after sign-up: the name, the account type, then — only after a
 * password sign-up on this device that is still unverified — Verify email
 * (it can be skipped: the server refuses an unverified account nothing),
 * then the existing profile setup. An absent `emailVerified` (stored
 * sessions, older servers) reads as verified.
 */
export function signedInStep(input: {
  user: Pick<TokenPair['user'], 'fullName' | 'roleConfirmed' | 'emailVerified'>;
  /** Verify email is still offered to this account (src/store/email-verify-offer.ts). */
  verifyOffered: boolean;
}): SignedInStep {
  if (accountHasNoName(input.user)) return SIGNED_IN_STEPS.Name;
  if (!input.user.roleConfirmed) return SIGNED_IN_STEPS.AccountType;
  if (input.verifyOffered && input.user.emailVerified === false) return SIGNED_IN_STEPS.VerifyEmail;
  return SIGNED_IN_STEPS.Profile;
}

/** A `notice` param the screen knows, or null. */
export function authNoticeFromParam(value: unknown, allowed: readonly AuthNotice[]): AuthNotice | null {
  return typeof value === 'string' && (allowed as readonly string[]).includes(value)
    ? (value as AuthNotice)
    : null;
}

export const AUTH_NOTICE_COPY: Record<AuthNotice, { key: string; tone: 'notice' | 'danger' }> = {
  [AUTH_NOTICES.NoAccount]: { key: 'auth.notices.noAccount', tone: 'notice' },
  [AUTH_NOTICES.ResetLinkRetired]: { key: 'auth.notices.resetLinkRetired', tone: 'notice' },
  [AUTH_NOTICES.SocialEmailUnverified]: { key: 'auth.notices.socialEmailUnverified', tone: 'notice' },
};

export type SocialAuthOutcome =
  /** Sign-in with no account: Create account, saying so. */
  | { kind: 'noAccount' }
  /** The provider has not verified the email: Sign in (email + password), saying so. */
  | { kind: 'emailUnverified' }
  /**
   * Anything else: the form message. `reference` is a short, non-personal
   * tag for an unexpected failure (HTTP status and error code, or the native
   * SDK's error code) shown after the message, so a tester's screenshot says
   * which step failed. Never a token, an email or a server message.
   */
  | { kind: 'message'; key: string; reference?: string };

/** AUTH_PROVIDER_NOT_CONFIGURED: the server cannot check Apple / Google tokens yet. */
export const PROVIDER_NOT_CONFIGURED_KEY = 'auth.social.notConfigured';

/**
 * EMAIL_IN_USE on an Apple / Google sign-up: an ON-SET account already has the
 * provider's email. Said on the screen the person is on; no button, no other
 * screen, and no promise of a way in (admin accounts cannot sign in to the app).
 */
export const SOCIAL_EMAIL_IN_USE_KEY = 'auth.social.emailInUse';

/** SOCIAL_TOKEN_INVALID: the server could not confirm the Apple / Google token. */
export const SOCIAL_TOKEN_INVALID_KEY = 'auth.social.tokenInvalid';

/** POST /auth/apple or /auth/google refused. */
export function socialAuthOutcome(error: unknown): SocialAuthOutcome {
  if (isAuthError(error, AUTH_ERROR_CODES.AccountNotFound)) return { kind: 'noAccount' };
  if (isAuthError(error, AUTH_ERROR_CODES.SocialEmailUnverified)) return { kind: 'emailUnverified' };
  if (isAuthError(error, AUTH_ERROR_CODES.EmailInUse)) return { kind: 'message', key: SOCIAL_EMAIL_IN_USE_KEY };
  if (isAuthError(error, AUTH_ERROR_CODES.SocialTokenInvalid)) {
    const reference = failureReference(error);
    return reference
      ? { kind: 'message', key: SOCIAL_TOKEN_INVALID_KEY, reference }
      : { kind: 'message', key: SOCIAL_TOKEN_INVALID_KEY };
  }
  if (isAuthError(error, AUTH_ERROR_CODES.AuthProviderNotConfigured)) {
    return { kind: 'message', key: PROVIDER_NOT_CONFIGURED_KEY };
  }
  const key = authErrorCopyKey(error);
  const reference = key === GENERIC_AUTH_ERROR_KEY ? failureReference(error) : null;
  return reference ? { kind: 'message', key, reference } : { kind: 'message', key };
}

const GENERIC_AUTH_ERROR_KEY = 'auth.errors.generic';

/** A plain identifier; anything else (a sentence, an address) is dropped rather than shown. */
const SAFE_CODE = /^[A-Za-z0-9_.-]{1,48}$/;

/**
 * "401 · INVALID_ID_TOKEN" for a refused request, "SDK · ERR_REQUEST_UNKNOWN"
 * for a native sign-in sheet that failed, or null when there is nothing safe
 * to show.
 */
export function failureReference(error: unknown): string | null {
  if (typeof error !== 'object' || error === null) return null;
  const e = error as { status?: unknown; code?: unknown };
  let code: string | null = null;
  if (typeof e.code === 'string' && SAFE_CODE.test(e.code)) code = e.code;
  else if (typeof e.code === 'number' && Number.isInteger(e.code)) code = String(e.code);
  if (typeof e.status === 'number' && Number.isInteger(e.status) && e.status > 0) {
    return code ? `${e.status} · ${code}` : String(e.status);
  }
  return code ? `SDK · ${code}` : null;
}

/** The form line for a failure: the copy, then its reference in brackets when there is one. */
export function socialFailureLine(message: string, reference: string | undefined): string {
  return reference ? `${message} (${reference})` : message;
}

/** HTTP statuses that mean "the server has no such endpoint (yet)". */
const ENDPOINT_MISSING_STATUSES: readonly number[] = [404, 405, 501];

/** The server refused the name itself (PATCH /me validation). */
const NAME_REFUSED_STATUS = 400;

/**
 * PATCH /me {fullName} failed on the name step. The endpoint is in the
 * contract, but a server deployed before it answers 404/405/501: the step
 * must not trap every new user there, so a missing endpoint lets them on
 * (the name is kept in the stored session, which survives the server's null:
 * mergeIncomingPair). A 400 is about the name: said under the field.
 * Anything else is said above the button and retried.
 */
export function nameSaveOutcome(error: unknown): 'continue' | 'invalid' | 'retry' {
  const status = authErrorStatus(error);
  if (status === null) return 'retry';
  if (ENDPOINT_MISSING_STATUSES.includes(status)) return 'continue';
  return status === NAME_REFUSED_STATUS ? 'invalid' : 'retry';
}

/**
 * Where a retired route sends an old link or a flow left half-way in the
 * previous build: a sign-in to Sign in, the retired join and email sign-up
 * screens to Create account, everything else to Welcome. An address an old link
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
  if (input.route === LEGACY_AUTH_ROUTES.Join || input.route === LEGACY_AUTH_ROUTES.EmailSignup) {
    return { pathname: AUTH_ROUTES.SignUp };
  }
  if (!signIn) return { pathname: SIGNED_OUT_ENTRY_ROUTE };
  const email = typeof input.email === 'string' ? input.email.trim() : '';
  return email
    ? { pathname: AUTH_ROUTES.SignIn, params: { email } }
    : { pathname: AUTH_ROUTES.SignIn };
}
