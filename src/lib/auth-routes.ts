// =============================================================================
// Signed-out routes (B1, 2026-12-21; the join / sign-in redesign before it).
// -----------------------------------------------------------------------------
// welcome (3 photo slides, Skip) ─┬ Get started / Skip → Create account ─┐
//                                 └ Sign in ─┬ Apple / Google / email    │
//                                            └ Forgot password → Reset   │
// A new account then gets Choose your account (/role), Verify email (a
// password sign-up only) and its type's profile setup, through the root
// gate (post-auth.ts, signedInStep). One module owns the paths so screens,
// guards and the welcome screen never spell them out.
// =============================================================================

export const AUTH_ROUTES = {
  /** The signed-out entry: three photo slides, Skip, Get started and Sign in. */
  Entry: '/welcome',
  /** Create account: name, email, password, referral code, the two ticks; Apple / Google. */
  SignUp: '/auth/signup',
  /** Apple, Google, or email + password, and "Forgot password?". */
  SignIn: '/auth/signin',
  /** The address to email a 6-digit reset code to (`email`, `notice` params). */
  Forgot: '/auth/forgot',
  /** The code from the email and a new password (`email` param). */
  ResetPassword: '/auth/reset',
  /** Name step, for a new account that has no name yet (Apple / Google). */
  Name: '/auth/name',
  /** Terms / Privacy sheet. */
  Legal: '/legal',
} as const;

/** Where every signed-out bounce lands. */
export const SIGNED_OUT_ENTRY_ROUTE = AUTH_ROUTES.Entry;

/** B1: Verify your email, after a password sign-up (signed in; can be skipped). */
export const VERIFY_EMAIL_ROUTE = '/verify-email';

/**
 * Retired routes that still resolve, so an old link or a flow left half-way
 * in the previous build lands somewhere sensible (legacyAuthRedirect in
 * post-auth.ts): the email and code screens, the account-type step and the
 * old returning-user screen.
 */
export const LEGACY_AUTH_ROUTES = {
  Email: '/auth/email',
  Verify: '/auth/verify',
  AccountType: '/auth/account-type',
  Login: '/auth/login',
  /** The photo slides before B1, now Welcome. */
  Intro: '/intro',
  /** Join as talent / producer (2026-12-17 to B1), now Create account. */
  Join: '/auth/join',
  /** Sign up with email (2026-12-17 to B1), now Create account. */
  EmailSignup: '/auth/email-signup',
} as const;

/** The `intent` param value the old email and code screens carried for Sign in. */
export const LEGACY_SIGN_IN_INTENT = 'signin';

/**
 * `notice` param of Create account, Sign in and Forgot password: a one-line
 * message the screen opens with, after something sent the user there.
 */
export const AUTH_NOTICES = {
  /** Create account: an Apple or Google sign-in found no account. */
  NoAccount: 'noAccount',
  /** Forgot password: an old reset link was opened; reset works with a code now. */
  ResetLinkRetired: 'resetLinkRetired',
  /**
   * Sign in: an Apple / Google sign-up was refused because the provider has
   * not verified the email (SOCIAL_EMAIL_UNVERIFIED): use email and password.
   */
  SocialEmailUnverified: 'socialEmailUnverified',
  /**
   * Sign in: an Apple / Google sign-up was refused because an ON-SET account
   * already uses the provider's email (EMAIL_IN_USE): sign in the way that
   * account was made. Promises no particular way: some accounts (admins)
   * cannot sign in to the app at all.
   */
  SocialEmailInUse: 'socialEmailInUse',
} as const;

export type AuthNotice = (typeof AUTH_NOTICES)[keyof typeof AUTH_NOTICES];

/** The talent's categories and skills steps, now run after the account exists. */
export const TALENT_FUNNEL_ROUTES = {
  Cats: '/funnel/cats',
  Skills: '/funnel/skills',
} as const;

export const TALENT_ONBOARDING_ROUTE = '/talent-onboarding';

/** B7: a guardian account's profile setup (the child's profile), instead of the wizard. */
export const GUARDIAN_SETUP_ROUTE = '/guardian-setup';
