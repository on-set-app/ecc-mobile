// =============================================================================
// Signed-out routes (round 4 set 2, email-first sign-up).
// -----------------------------------------------------------------------------
// intro photos → email → code → account type (new users only) → name →
// onboarding. One module owns the paths so screens, guards and the intro
// screen never spell them out.
// =============================================================================

export const AUTH_ROUTES = {
  /** The one email-entry screen: sign-in and sign-up both start here. */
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
export const SIGNUP_ENTRY_ROUTE = AUTH_ROUTES.Email;

// Retired but still resolving, for old links: /welcome and /auth/login both
// redirect to the entry.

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
