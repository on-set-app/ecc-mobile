import { EmailStatusResult, LoginEmail, type OtpVerifyInput } from '../shared/dto/auth';
import { Roles } from '../shared/enums';
import type { FunnelAccountChoice, FunnelState, SignupConsentDraft } from '../store/funnel';

import { accountExistsFromError } from './account-exists';
import { AUTH_ERROR_CODES, isAuthError, retryAfterSeconds } from './auth-error-codes';
import {
  AUTH_ROUTES,
  TALENT_FUNNEL_ROUTES,
  VERIFY_MODES,
  VERIFY_NOTICES,
  type VerifyNotice,
} from './auth-routes';
import { shouldKeepFunnelAfterVerify } from './funnel-retention';

// =============================================================================
// Email-first sign-up (round 4 set 2, SET2-CONTRACT.md Part 1) — the flow's
// decisions, free of React and the network so jest can reach every branch.
// -----------------------------------------------------------------------------
//   email ─ status ─┬ exists  → "You already have an account" + Sign in
//                   └ new / unknown → send the code
//   code  ─ verify WITHOUT signup ─┬ signed in        → in (existing account)
//                                  └ SIGNUP_REQUIRED  → account type
//   account type (role + consent) → name → verify WITH signup, same code
//       ├ signed in (a new row, or a half-made one the server finished —
//       │   whatever `isNewAccount` says) → POST /auth/role → onboarding
//       ├ ACCOUNT_EXISTS (set 1)   → the sheet
//       └ OTP_EXPIRED / OTP_INVALID → new code, code screen again, draft kept
//
// The email status only decides what the email screen says. The verify
// answers sort the user, so a failed status check costs nothing.
// =============================================================================

export type SignupRole = typeof Roles.TALENT | typeof Roles.PRODUCER;

// -----------------------------------------------------------------------------
// Email status
// -----------------------------------------------------------------------------

export const EMAIL_STATUS = {
  Exists: 'exists',
  New: 'new',
  /** The check failed (offline, 429, an old server): carry on as `New`. */
  Unknown: 'unknown',
} as const;

export type EmailStatus = (typeof EMAIL_STATUS)[keyof typeof EMAIL_STATUS];

export function emailStatusFromResponse(body: unknown): EmailStatus {
  const parsed = EmailStatusResult.safeParse(body);
  if (!parsed.success) return EMAIL_STATUS.Unknown;
  return parsed.data.exists ? EMAIL_STATUS.Exists : EMAIL_STATUS.New;
}

/** Longer than this and the user is better served by the code than the wait. */
export const EMAIL_STATUS_TIMEOUT_MS = 6000;

/**
 * Ask the server, never throw: any failure — offline, throttled, a server
 * without the route, no answer in time — is `Unknown`.
 */
export async function lookUpEmailStatus(
  fetchStatus: () => Promise<unknown>,
  options: { timeoutMs?: number } = {},
): Promise<EmailStatus> {
  const timeoutMs = options.timeoutMs ?? EMAIL_STATUS_TIMEOUT_MS;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timedOut = new Promise<EmailStatus>((resolve) => {
    timer = setTimeout(() => resolve(EMAIL_STATUS.Unknown), timeoutMs);
  });
  const answered = (async () => {
    try {
      return emailStatusFromResponse(await fetchStatus());
    } catch {
      return EMAIL_STATUS.Unknown;
    }
  })();
  try {
    return await Promise.race([answered, timedOut]);
  } finally {
    clearTimeout(timer);
  }
}

export const EMAIL_STEPS = {
  /** Say "You already have an account" under the field, with Sign in. */
  OfferSignIn: 'offerSignIn',
  /** Request the code and open the code screen. */
  SendCode: 'sendCode',
} as const;

export type EmailStep = (typeof EMAIL_STEPS)[keyof typeof EMAIL_STEPS];

export function emailStepAfterStatus(status: EmailStatus): EmailStep {
  return status === EMAIL_STATUS.Exists ? EMAIL_STEPS.OfferSignIn : EMAIL_STEPS.SendCode;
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

/**
 * The contract's table: email status × the first verify (no `signup` block).
 * The status never changes the answer — that is the point: an existing
 * account signs in at the code step even when the status check failed or
 * said otherwise, and never sees the account-type screen.
 */
export function nextStepAfterEmailAndVerify(
  _status: EmailStatus,
  outcome: VerifyOutcome,
): SignupStep {
  return nextStepAfterVerify({ outcome, signupSent: false, codeSource: CODE_SOURCES.Typed });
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

export function canContinueAccountType(input: {
  role: SignupRole | null;
  consent: boolean;
}): boolean {
  return input.role !== null && input.consent;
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
