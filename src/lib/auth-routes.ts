// =============================================================================
// Signed-out routes (the join / sign-in redesign, 2026-12-17).
// -----------------------------------------------------------------------------
// intro photos → welcome ─┬ Join as talent   ─┐
//                         ├ Join as producer ─┴→ join (role) ─┬ Apple / Google
//                         │                                   └ email → Sign up with email
//                         └ Sign in → Apple / Google / email + password
// A new account then gets the name step and its role's onboarding; an
// existing one goes into the app (post-auth.ts). One module owns the paths
// so screens, guards and the intro screen never spell them out.
// =============================================================================

export const AUTH_ROUTES = {
  /** The signed-out entry: logo, tagline, Join as talent / producer, Sign in. */
  Entry: '/welcome',
  /** One sign-up screen per role (`role` param): Apple, Google, email. */
  Join: '/auth/join',
  /** Email + password sign-up, after "Continue with email" (`role` param). */
  EmailSignup: '/auth/email-signup',
  /** Apple, Google, or email + password, and "Forgot password?". */
  SignIn: '/auth/signin',
  /** "Set a new password", opened by the reset email's link (`token` param). */
  ResetPassword: '/auth/reset-password',
  /** Name step, right after a new account is made. */
  Name: '/auth/signup',
  /** Terms / Privacy sheet. */
  Legal: '/legal',
} as const;

/** Where the intro photos (and every signed-out bounce) hand over to. */
export const SIGNED_OUT_ENTRY_ROUTE = AUTH_ROUTES.Entry;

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
} as const;

/** The `intent` param value the old email and code screens carried for Sign in. */
export const LEGACY_SIGN_IN_INTENT = 'signin';

/**
 * The reset email's universal link, `https://on-set.app/reset-password?token=…`.
 * expo-router maps it to app/reset-password.tsx, which hands the token on to
 * AUTH_ROUTES.ResetPassword (the `onset://auth/reset-password` form lands
 * there directly).
 */
export const RESET_PASSWORD_LINK_PATH = '/reset-password';

/** `role` param of the join and email sign-up screens. */
export const JOIN_ROLES = {
  Talent: 'talent',
  Producer: 'producer',
} as const;

export type JoinRole = (typeof JOIN_ROLES)[keyof typeof JOIN_ROLES];

/**
 * `notice` param of Welcome and Sign in: a one-line message the screen opens
 * with, after something sent the user there.
 */
export const AUTH_NOTICES = {
  /** Welcome: an Apple or Google sign-in found no account. */
  NoAccount: 'noAccount',
  /** Sign in: the new password is saved; sign in with it. */
  PasswordReset: 'passwordReset',
  /** Sign in: the reset link was used or too old; ask for a new one. */
  ResetLinkInvalid: 'resetLinkInvalid',
  /**
   * Sign in: an Apple / Google sign-up was refused because the provider has
   * not verified the email (SOCIAL_EMAIL_UNVERIFIED): use email and password.
   */
  SocialEmailUnverified: 'socialEmailUnverified',
  /** Sign in: the reset link arrived without a usable token; ask for a new one. */
  ResetLinkIncomplete: 'resetLinkIncomplete',
} as const;

export type AuthNotice = (typeof AUTH_NOTICES)[keyof typeof AUTH_NOTICES];

/** The talent's categories and skills steps, now run after the account exists. */
export const TALENT_FUNNEL_ROUTES = {
  Cats: '/funnel/cats',
  Skills: '/funnel/skills',
} as const;

export const TALENT_ONBOARDING_ROUTE = '/talent-onboarding';
