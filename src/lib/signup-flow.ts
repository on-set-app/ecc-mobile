import { LoginEmail, type OtpVerifyInput } from '../shared/dto/auth';
import { Roles } from '../shared/enums';
import type { FunnelAccountChoice, FunnelState, SignupConsentDraft } from '../store/funnel';

import { accountExistsFromError } from './account-exists';
import {
  AUTH_ERROR_CODES,
  authErrorCopyKey,
  isAuthError,
  retryAfterSeconds,
} from './auth-error-codes';
import {
  AUTH_INTENTS,
  AUTH_ROUTES,
  otherAuthIntent,
  type AuthIntent,
  TALENT_FUNNEL_ROUTES,
  VERIFY_MODES,
  VERIFY_NOTICES,
  type VerifyNotice,
} from './auth-routes';
import { shouldKeepFunnelAfterVerify } from './funnel-retention';

// =============================================================================
// Signed-out flow (round 4 set 2, SET2-CONTRACT.md Part 1; the Sign in /
// Sign up entry since 2026-12-16) — the flow's decisions, free of React and
// the network so jest can reach every branch.
// -----------------------------------------------------------------------------
//   entry ─┬ Sign up ─┐
//          └ Sign in ─┴→ email (worded by the intent) → send the code
//   code  ─ verify WITHOUT signup ─┬ signed in        → in (existing account,
//                                  │                     also from Sign up)
//                                  └ SIGNUP_REQUIRED  → account type (unknown
//                                                        address, also from
//                                                        Sign in, with a note)
//   account type (role + consent) → name → verify WITH signup, same code
//       ├ signed in (a new row, or a half-made one the server finished —
//       │   whatever `isNewAccount` says) → POST /auth/role → onboarding
//       ├ ACCOUNT_EXISTS (set 1)   → the sheet
//       └ OTP_EXPIRED / OTP_INVALID → new code, code screen again, draft kept
//
// The intent (which entry button was pressed) only words the screens: both
// send the same requests, and the verify answers sort the user. Nothing asks
// the server whether an address has an account before the code is checked —
// the app no longer calls POST /auth/email/status.
// =============================================================================

export type SignupRole = typeof Roles.TALENT | typeof Roles.PRODUCER;

// -----------------------------------------------------------------------------
// The email screen
// -----------------------------------------------------------------------------

export interface EmailScreenCopy {
  titleKey: string;
  subKey: string;
  /** The primary button. */
  ctaKey: string;
  /** The text link under the field that opens the other intent. */
  switchKey: string;
  switchTo: AuthIntent;
}

const EMAIL_SCREEN_COPY: Record<AuthIntent, Omit<EmailScreenCopy, 'switchTo'>> = {
  [AUTH_INTENTS.SignUp]: {
    titleKey: 'auth.email.signUp.title',
    subKey: 'auth.email.signUp.sub',
    ctaKey: 'auth.entry.signUp',
    switchKey: 'auth.email.signUp.switch',
  },
  [AUTH_INTENTS.SignIn]: {
    titleKey: 'auth.email.signIn.title',
    subKey: 'auth.email.signIn.sub',
    ctaKey: 'auth.entry.signIn',
    switchKey: 'auth.email.signIn.switch',
  },
};

/** What the email screen says in each intent. Nothing else differs. */
export function emailScreenCopy(intent: AuthIntent): EmailScreenCopy {
  return { ...EMAIL_SCREEN_COPY[intent], switchTo: otherAuthIntent(intent) };
}

export type EmailCodeRequestStep =
  /** A code is on its way (or went out moments ago): the code screen. */
  | { openCodeScreen: true }
  /** No code: the line to show under the field. */
  | { openCodeScreen: false; errorKey: string };

/**
 * What follows POST /auth/otp/request on the email screen, in either intent.
 * `requestError` is null when the request succeeded. The server's resend
 * cooldown means a code sent seconds ago is still good, so it is typed;
 * every other failure — throttling (OTP_TOO_MANY_ATTEMPTS, RATE_LIMITED, a
 * bare 429), offline, a server error — stays on the screen with its line.
 */
export function emailStepAfterCodeRequest(requestError: unknown): EmailCodeRequestStep {
  if (requestError === null || requestError === undefined) return { openCodeScreen: true };
  if (isAuthError(requestError, AUTH_ERROR_CODES.OtpResendCooldown)) {
    return { openCodeScreen: true };
  }
  return { openCodeScreen: false, errorKey: authErrorCopyKey(requestError) };
}

// -----------------------------------------------------------------------------
// Verify outcomes and the step that follows
// -----------------------------------------------------------------------------

export const VERIFY_OUTCOMES = {
  SignedIn: 'signedIn',
  SignupRequired: 'signupRequired',
  AccountExists: 'accountExists',
  CodeInvalid: 'codeInvalid',
  CodeExpired: 'codeExpired',
  /** Anything else: network, throttling, a locked or admin account. */
  Failed: 'failed',
} as const;

export type VerifyOutcome = (typeof VERIFY_OUTCOMES)[keyof typeof VERIFY_OUTCOMES];

export function verifyOutcomeFromError(value: unknown): Exclude<VerifyOutcome, 'signedIn'> {
  if (isAuthError(value, AUTH_ERROR_CODES.SignupRequired)) return VERIFY_OUTCOMES.SignupRequired;
  if (accountExistsFromError(value)) return VERIFY_OUTCOMES.AccountExists;
  if (isAuthError(value, AUTH_ERROR_CODES.OtpInvalid)) return VERIFY_OUTCOMES.CodeInvalid;
  if (isAuthError(value, AUTH_ERROR_CODES.OtpExpired)) return VERIFY_OUTCOMES.CodeExpired;
  return VERIFY_OUTCOMES.Failed;
}

/** Where the code being verified came from. */
export const CODE_SOURCES = {
  /** Typed on the code screen just now. */
  Typed: 'typed',
  /** Checked earlier and carried to the last step (it cannot be a typo). */
  Carried: 'carried',
} as const;

export type CodeSource = (typeof CODE_SOURCES)[keyof typeof CODE_SOURCES];

export const SIGNUP_STEPS = {
  /** Session stored; the root gate picks home, onboarding or /role. */
  SignedIn: 'signedIn',
  /** New users only: role cards and consent. */
  AccountType: 'accountType',
  /** Set 1's sheet: "This email already has an account". */
  AccountExistsSheet: 'accountExistsSheet',
  /** Send a new code and ask for it, keeping role, consent and name. */
  ReaskCode: 'reaskCode',
  /** Show the error where the user is. */
  Stay: 'stay',
} as const;

export type SignupStep = (typeof SIGNUP_STEPS)[keyof typeof SIGNUP_STEPS];

export function nextStepAfterVerify(input: {
  outcome: VerifyOutcome;
  /** Whether the call carried the `signup` block. */
  signupSent: boolean;
  codeSource: CodeSource;
}): SignupStep {
  switch (input.outcome) {
    case VERIFY_OUTCOMES.SignedIn:
      return SIGNUP_STEPS.SignedIn;
    case VERIFY_OUTCOMES.SignupRequired:
      return SIGNUP_STEPS.AccountType;
    case VERIFY_OUTCOMES.AccountExists:
      return SIGNUP_STEPS.AccountExistsSheet;
    case VERIFY_OUTCOMES.CodeExpired:
      // Before the account-type screen the user asks for a new code
      // themselves; at the last step the app does it for them.
      return input.signupSent ? SIGNUP_STEPS.ReaskCode : SIGNUP_STEPS.Stay;
    case VERIFY_OUTCOMES.CodeInvalid:
      // A carried code was right once, so "invalid" means it is gone.
      return input.signupSent && input.codeSource === CODE_SOURCES.Carried
        ? SIGNUP_STEPS.ReaskCode
        : SIGNUP_STEPS.Stay;
    default:
      return SIGNUP_STEPS.Stay;
  }
}

/** The code screen's resend timer after a code went out. */
export const OTP_RESEND_SECONDS = 30;

/** A wait longer than this in the `wait` param is not one the server sent. */
export const MAX_RESEND_WAIT_SECONDS = 3600;

export interface ReplacementCodeScreen {
  /** The line under the boxes. */
  notice: VerifyNotice;
  /** Seconds until Resend is offered; 0 offers it at once. */
  resendWaitSeconds: number;
}

/**
 * How the code screen opens after the app asked for a replacement code. It
 * only says "we sent you a new one", and only starts the resend timer, when
 * one was sent.
 */
export function codeScreenAfterNewCodeRequest(requestError: unknown): ReplacementCodeScreen {
  if (requestError === null || requestError === undefined) {
    return { notice: VERIFY_NOTICES.NewCodeSent, resendWaitSeconds: OTP_RESEND_SECONDS };
  }
  // Cooldown: a code went out moments ago and nothing new was sent. Resend
  // opens when the server allows the next request.
  if (isAuthError(requestError, AUTH_ERROR_CODES.OtpResendCooldown)) {
    return {
      notice: VERIFY_NOTICES.CodeJustSent,
      resendWaitSeconds: retryAfterSeconds(requestError) ?? OTP_RESEND_SECONDS,
    };
  }
  // Offline, throttled, a server error: no code is on its way, so Resend is
  // there to press.
  return { notice: VERIFY_NOTICES.CodeExpired, resendWaitSeconds: 0 };
}

const WAIT_PARAM_PATTERN = /^\d{1,6}$/;

/** The code screen's `wait` param: seconds until Resend, the usual timer if absent. */
export function resendWaitFromParam(value: unknown): number {
  if (typeof value !== 'string' || !WAIT_PARAM_PATTERN.test(value)) return OTP_RESEND_SECONDS;
  return Math.min(Number(value), MAX_RESEND_WAIT_SECONDS);
}

// -----------------------------------------------------------------------------
// Account type: role + consent
// -----------------------------------------------------------------------------

/** The line that explains why a sign-in landed on the account-type screen. */
export const NO_ACCOUNT_NOTE_KEY = 'auth.accountType.noAccountNote';

/**
 * The account-type screen's note, from its `intent` param. Only someone who
 * pressed Sign in is told there is no account for the address yet; on the
 * Sign up path the screen is simply the next step. A missing or unknown
 * param shows nothing.
 */
export function accountTypeNoteKey(intentParam: unknown): string | null {
  return intentParam === AUTH_INTENTS.SignIn ? NO_ACCOUNT_NOTE_KEY : null;
}

export function canContinueAccountType(input: {
  role: SignupRole | null;
  consent: boolean;
}): boolean {
  return input.role !== null && input.consent;
}

/** The account-type step's fields, in screen order (round 4, F). */
export const ACCOUNT_TYPE_FIELDS = ['role', 'consent'] as const;

export type AccountTypeField = (typeof ACCOUNT_TYPE_FIELDS)[number];

/**
 * What is missing on the account-type step, as copy keys per field. Continue
 * stays enabled (the step is a choice plus a checkbox, not a single choice)
 * and says this under each part when pressed.
 */
export function accountTypeIssues(input: {
  role: SignupRole | null;
  consent: boolean;
}): Partial<Record<AccountTypeField, string>> {
  const issues: Partial<Record<AccountTypeField, string>> = {};
  if (input.role === null) issues.role = 'auth.accountType.errors.role';
  if (!input.consent) issues.consent = 'auth.accountType.errors.consent';
  return issues;
}

export function roleFromAccountChoice(acct: FunnelAccountChoice): SignupRole {
  return acct === 'agent' ? Roles.PRODUCER : Roles.TALENT;
}

function accountChoiceFromRole(role: SignupRole): FunnelAccountChoice {
  return role === Roles.PRODUCER ? 'agent' : 'adult';
}

export interface LegalVersions {
  readonly TERMS: string;
  readonly PRIVACY: string;
}

/**
 * What Continue on the account-type screen writes to the sign-up draft. A
 * draft written for another address is someone else's attempt on this
 * device: its name, categories and skills are dropped with it.
 */
export function accountTypeDraftPatch(
  draft: FunnelState,
  role: SignupRole,
  email: string,
  versions: LegalVersions,
): Partial<FunnelState> {
  const own: Partial<FunnelState> = {
    acct: accountChoiceFromRole(role),
    email,
    consent: { termsVersion: versions.TERMS, privacyVersion: versions.PRIVACY },
  };
  if (draft.email === email) return own;
  return { ...own, fullName: '', stageName: undefined, categories: [], skills: [] };
}

function consentIsCurrent(consent: SignupConsentDraft | undefined, versions: LegalVersions) {
  return (
    consent !== undefined &&
    consent.termsVersion === versions.TERMS &&
    consent.privacyVersion === versions.PRIVACY
  );
}

/**
 * The account-type screen's starting state. A draft written for another
 * address belongs to someone else's attempt on this device: nothing of it is
 * restored. Consent to an older document version is asked again.
 */
export function accountTypeSelectionsForEmail(
  draft: FunnelState,
  email: string,
  versions: LegalVersions,
): { role: SignupRole | null; consent: boolean } {
  if (draft.email !== email || draft.consent === undefined) return { role: null, consent: false };
  return {
    role: roleFromAccountChoice(draft.acct),
    consent: consentIsCurrent(draft.consent, versions),
  };
}

const MIN_FULL_NAME_LENGTH = 2;

export type SignupBlockResult =
  | { ok: true; role: SignupRole; signup: NonNullable<OtpVerifyInput['signup']> }
  /** The draft is missing a step: the route that collects it. */
  | { ok: false; route: typeof AUTH_ROUTES.AccountType | typeof AUTH_ROUTES.Name };

/**
 * The `signup` block of the last verify, from the draft. Consent is taken on
 * the account-type screen only; its versions travel here.
 */
export function signupBlockFromDraft(
  draft: FunnelState,
  email: string,
  locale: 'en' | 'ar',
  versions: LegalVersions,
): SignupBlockResult {
  if (draft.email !== email || !consentIsCurrent(draft.consent, versions)) {
    return { ok: false, route: AUTH_ROUTES.AccountType };
  }
  const fullName = draft.fullName.trim();
  if (fullName.length < MIN_FULL_NAME_LENGTH) return { ok: false, route: AUTH_ROUTES.Name };
  return {
    ok: true,
    role: roleFromAccountChoice(draft.acct),
    signup: {
      fullName,
      consent: { termsVersion: versions.TERMS, privacyVersion: versions.PRIVACY, locale },
    },
  };
}

// -----------------------------------------------------------------------------
// After a successful verify
// -----------------------------------------------------------------------------

export interface SignInCompletionPlan {
  /** The role to confirm with POST /auth/role, or null to leave it alone. */
  roleToConfirm: SignupRole | null;
  /**
   * `clear`: nothing reads the draft any more. `keep-profile-fields`: a
   * talent's name and stage name feed onboarding; address and consent go.
   */
  funnel: 'clear' | 'keep-profile-fields';
  clearPrelaunchRole: boolean;
}

/**
 * What follows a successful verify. Only one thing decides it: whether the
 * call carried the `signup` block.
 *   * Without it the account existed before: nothing of the draft is applied
 *     and no role is picked here (if theirs is somehow unconfirmed, /role
 *     asks, with nothing pre-selected).
 *   * With it this is a sign-up, whatever the answer says about the row. The
 *     server also finishes a half-made row (a user with no profile yet) on
 *     this call and answers `isNewAccount: false`, possibly with a role an
 *     earlier attempt confirmed — so neither field is read: POST /auth/role
 *     always follows with the picked role. A finished account never gets
 *     here; it answers ACCOUNT_EXISTS.
 */
export function signInCompletionPlan(input: {
  signupSent: boolean;
  draftRole: SignupRole | null;
}): SignInCompletionPlan {
  if (!input.signupSent) {
    return { roleToConfirm: null, funnel: 'clear', clearPrelaunchRole: true };
  }
  const keep =
    input.draftRole !== null &&
    shouldKeepFunnelAfterVerify({
      mode: VERIFY_MODES.Signup,
      acct: accountChoiceFromRole(input.draftRole),
    });
  return {
    roleToConfirm: input.draftRole,
    funnel: keep ? 'keep-profile-fields' : 'clear',
    clearPrelaunchRole: false,
  };
}

/**
 * The draft once POST /auth/role has answered. A failed call never blocks
 * the way in — the root gate takes over: an unconfirmed role goes to /role
 * (the picked card pre-selected), a confirmed one to that role's onboarding.
 * Only one case touches the draft: the account keeps a confirmed role that
 * is not the picked one (a half-made row from an earlier attempt, and the
 * change was refused or did not get through). Its onboarding must not read
 * a draft written for the other role.
 */
export function draftAfterRoleCall(input: {
  /** POST /auth/role succeeded. */
  confirmed: boolean;
  pickedRole: SignupRole;
  /** `TokenPair.user` of the verify answer. */
  accountRole: string;
  accountRoleConfirmed: boolean;
}): 'keep' | 'clear' {
  if (input.confirmed || !input.accountRoleConfirmed) return 'keep';
  return input.accountRole === input.pickedRole ? 'keep' : 'clear';
}

/**
 * The verify succeeded — the server consumed the code — and what follows
 * (storing the session, the draft) threw. Not a verify failure: the code
 * must not be cleared or blamed; completion is what gets retried.
 */
export class SignInCompletionError extends Error {
  constructor(cause: unknown) {
    super('Sign-in completion failed', { cause });
    this.name = 'SignInCompletionError';
  }
}

export function isSignInCompletionError(value: unknown): value is SignInCompletionError {
  return value instanceof SignInCompletionError;
}

/** The line for a failed completion: generic, with "try again". */
export const SIGN_IN_COMPLETION_ERROR_KEY = 'auth.errors.generic';

// -----------------------------------------------------------------------------
// Guards and ordering
// -----------------------------------------------------------------------------

const CODE_PATTERN = /^\d{6}$/;

/** Account type and name are only reachable with a checked code in hand. */
export function hasSignupTicket(params: { email?: unknown; code?: unknown }): boolean {
  return (
    typeof params.code === 'string' &&
    CODE_PATTERN.test(params.code) &&
    LoginEmail.safeParse(params.email).success
  );
}

/**
 * Categories and skills now come after the account exists and before the
 * profile wizard, which cannot create a profile without a category.
 */
export function talentOnboardingEntryRoute(input: {
  profileExists: boolean;
  categoryCount: number;
}): typeof TALENT_FUNNEL_ROUTES.Cats | null {
  if (input.profileExists || input.categoryCount > 0) return null;
  return TALENT_FUNNEL_ROUTES.Cats;
}

/** The talent step bar: Account · What you do · Skills · Profile. */
export const TALENT_SIGNUP_STEP_ORDER = ['account', 'cats', 'skills', 'profile'] as const;

export type TalentSignupStepKey = (typeof TALENT_SIGNUP_STEP_ORDER)[number];

export function talentSignupStepIndex(key: TalentSignupStepKey): number {
  return TALENT_SIGNUP_STEP_ORDER.indexOf(key);
}
