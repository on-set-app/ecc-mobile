// =============================================================================
// Signed-out routes (round 4 set 2, email-first sign-up; the Sign in / Sign up
// entry since 2026-12-16).
// -----------------------------------------------------------------------------
// intro photos → entry (Sign up · Sign in) → email → code → account type (new
// users only) → name → onboarding. One module owns the paths so screens,
// guards and the intro screen never spell them out.
// =============================================================================

export const AUTH_ROUTES = {
  /** The signed-out entry: the wordmark and the Sign up / Sign in choice. */
  Entry: '/welcome',
  /** Email entry, opened in one of the two intents (`intent` param). */
  Email: '/auth/email',
  /** Six-digit code. */
  Verify: '/auth/verify',
  /** Role cards + consent. New users only. */
  AccountType: '/auth/account-type',
  /** Name step: what is left of the old sign-up form. */
  Name: '/auth/signup',
  /** Terms / Privacy sheet. */
  Legal: '/legal',
} as const;

/** Where the intro photos (and every signed-out bounce) hand over to. */
export const SIGNED_OUT_ENTRY_ROUTE = AUTH_ROUTES.Entry;

// Retired but still resolving, for old links: /auth/login redirects to the
// email screen as a sign-in.

/**
 * `intent` param of the email screen, carried on to the code and
 * account-type screens: which of the entry's two buttons the user pressed.
 * It only words the screens. The requests are the same for both, and the
 * verify answer — not the intent — decides whether this is a sign-in or a
 * sign-up (signup-flow.ts).
 */
export const AUTH_INTENTS = {
  SignUp: 'signup',
  SignIn: 'signin',
} as const;

export type AuthIntent = (typeof AUTH_INTENTS)[keyof typeof AUTH_INTENTS];

/** A missing or unknown param (an old link) reads as the entry's primary action. */
export function authIntentFromParam(value: unknown): AuthIntent {
  return value === AUTH_INTENTS.SignIn ? AUTH_INTENTS.SignIn : AUTH_INTENTS.SignUp;
}

/**
 * The `intent` entry for the next screen's params, from this screen's own
 * param: carried only when it is one of the two intents, so a screen that
 * was reached without one passes none on.
 */
export function intentParams(value: unknown): { intent?: AuthIntent } {
  return value === AUTH_INTENTS.SignIn || value === AUTH_INTENTS.SignUp ? { intent: value } : {};
}

export function otherAuthIntent(intent: AuthIntent): AuthIntent {
  return intent === AUTH_INTENTS.SignIn ? AUTH_INTENTS.SignUp : AUTH_INTENTS.SignIn;
}

/** The talent's categories and skills steps, now run after the account exists. */
export const TALENT_FUNNEL_ROUTES = {
  Cats: '/funnel/cats',
  Skills: '/funnel/skills',
} as const;

export const TALENT_ONBOARDING_ROUTE = '/talent-onboarding';

/** `mode` param of the code screen. */
export const VERIFY_MODES = {
  /** First check of the code: no `signup` block, the server sorts the user. */
  Entry: 'entry',
  /** A fresh code for the last sign-up step, after the first one died. */
  Signup: 'signup',
} as const;

export type VerifyMode = (typeof VERIFY_MODES)[keyof typeof VERIFY_MODES];

export function verifyModeFromParam(value: unknown): VerifyMode {
  return value === VERIFY_MODES.Signup ? VERIFY_MODES.Signup : VERIFY_MODES.Entry;
}

/** `notice` param of the code screen. */
export const VERIFY_NOTICES = {
  /** The first code died at the last step; a new one was sent. */
  NewCodeSent: 'newCodeSent',
  /** The first code died and the new one could not be sent. */
  CodeExpired: 'codeExpired',
  /** The server's cooldown: a code went out moments ago, no new one was sent. */
  CodeJustSent: 'codeJustSent',
} as const;

export type VerifyNotice = (typeof VERIFY_NOTICES)[keyof typeof VERIFY_NOTICES];
