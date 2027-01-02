import { z } from 'zod';
import { UserRoleValues } from '../enums';
import { SafeNameField } from './name';
import { AccountPlanField } from './plan';
import { REFERRAL_CODE_INPUT_MAX_LENGTH, REFERRAL_DEVICE_ID_MAX_LENGTH } from './referral';
import { EgyptPhone } from './phone';

// =============================================================================
// Email addresses (2026-11-02). Mirror of the backend's src/shared/dto/auth.ts.
// The address is the account key, so it is trimmed and lower-cased here, the
// same way the server does it.
// =============================================================================
export const LOGIN_EMAIL_MAX_LENGTH = 254;

export const LoginEmail = z.string().trim().toLowerCase().email().max(LOGIN_EMAIL_MAX_LENGTH);

export const LoginLocale = z.enum(['en', 'ar']);
export type LoginLocale = z.infer<typeof LoginLocale>;

// The versioned consent a sign-up carries (ON-SET Phase 3). Taken by the
// two ticks on Create account: the Terms and Privacy Policy, and "I am 18 or
// older" (B1: `ageConfirmationVersion`, optional for old builds; an unknown
// version is 400 CONSENT_VERSION_UNKNOWN). The versions are LEGAL_DOC_VERSIONS.
export const SignupConsentInput = z.object({
  termsVersion: z.string().trim().min(1).max(40),
  privacyVersion: z.string().trim().min(1).max(40),
  locale: LoginLocale,
  ageConfirmationVersion: z.string().trim().min(1).max(40).optional(),
});
export type SignupConsentInput = z.infer<typeof SignupConsentInput>;

// =============================================================================
// Password, Apple and Google sign-in (2026-12-17, the join / sign-in redesign).
// -----------------------------------------------------------------------------
// Confirmed by the backend (AUTH-CONTRACT.md, 2026-12-17), all under /v1.
// Every shape is here (and every call in src/lib/auth-client.ts), so a
// contract change lands in one place. The email-code (OTP) endpoints stay on
// the server for old builds; this app no longer calls them.
// =============================================================================

/** The password rule (AUTH-CONTRACT.md): 8 to 128 characters, nothing else. */
export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 128;

/** Length in characters (code points), as the server counts it, not UTF-16 units. */
export function passwordLength(value: string): number {
  return Array.from(value).length;
}

export const PasswordField = z
  .string()
  .refine((v) => passwordLength(v) >= PASSWORD_MIN_LENGTH && passwordLength(v) <= PASSWORD_MAX_LENGTH, {
    message: `Password must be ${PASSWORD_MIN_LENGTH}-${PASSWORD_MAX_LENGTH} characters`,
  });

/** The two roles a person can join as. */
export const SignupRoleValues = ['TALENT', 'PRODUCER'] as const;
export const SignupRoleInput = z.enum(SignupRoleValues);

// Request types are named `…Body` (the schemas keep the `…Input` names the
// backend uses), so a schema and its type never share a name.

/** Which button started a native sign-in: a sign-up or a sign-in. */
export const SocialAuthIntentValues = ['signup', 'signin'] as const;
export const SocialAuthIntent = z.enum(SocialAuthIntentValues);
export type SocialAuthIntentValue = z.infer<typeof SocialAuthIntent>;

const ReferralCodeInput = z.string().max(REFERRAL_CODE_INPUT_MAX_LENGTH);
const DeviceIdInput = z.string().max(REFERRAL_DEVICE_ID_MAX_LENGTH);

// POST /auth/password/signup → TokenPair.
// 409 EMAIL_IN_USE (email), 400 WEAK_PASSWORD (password).
// B1: this app sends no `role`, so the account is made with no type
// (`user.roleConfirmed: false`) and the type, the referral code and the
// device id go with POST /auth/account-type. Old builds still send `role`
// (and then the referral code and device id here); the server ignores the
// latter two without it.
export const PasswordSignupInput = z.object({
  email: LoginEmail,
  password: PasswordField,
  role: SignupRoleInput.optional(),
  referralCode: ReferralCodeInput.optional(),
  deviceId: DeviceIdInput.optional(),
  consent: SignupConsentInput,
});
export type PasswordSignupBody = z.infer<typeof PasswordSignupInput>;

// POST /auth/password/login → TokenPair.
// 401 INVALID_CREDENTIALS: wrong email or password, or an account with no
// password (Apple / Google / old email-code); it never says which.
export const PasswordLoginInput = z.object({
  email: LoginEmail,
  password: z.string().min(1),
});
export type PasswordLoginBody = z.infer<typeof PasswordLoginInput>;

// What Apple and Google sign-ins share. `consent` travels on a sign-up only
// (required there: 400 VALIDATION_FAILED `params.field "consent"` without
// it); `role`, `referralCode` and `deviceId` are old builds' (B1: this app
// chooses the type after sign-up). A sign-in with no account answers 404
// ACCOUNT_NOT_FOUND, and a sign-up for an existing account signs it in.
// 503 AUTH_PROVIDER_NOT_CONFIGURED while the server's Apple / Google ids are unset.
const SocialAuthCommon = {
  intent: SocialAuthIntent,
  role: SignupRoleInput.optional(),
  referralCode: ReferralCodeInput.optional(),
  deviceId: DeviceIdInput.optional(),
  consent: SignupConsentInput.optional(),
};

// POST /auth/apple → TokenPair.
// `rawNonce` is the value whose SHA-256 went to Apple as the request nonce.
// `fullName`: Apple's name, sent on the first authorisation only. The server
// takes Apple's parts or a joined string; this app sends the parts.
export const AppleNameInput = z.object({
  givenName: z.string().max(120).nullish(),
  familyName: z.string().max(120).nullish(),
});
export const AppleAuthInput = z.object({
  identityToken: z.string().min(1),
  rawNonce: z.string().min(1),
  fullName: z.union([z.string().trim().max(400), AppleNameInput]).optional(),
  // The credential's one-time `authorizationCode`, sent on every Apple
  // sign-in. With the server's Apple key set it is exchanged for the token
  // revoked when the account is deleted; never refused (a bad code changes
  // nothing).
  authorizationCode: z.string().min(1).max(8192).nullish(),
  ...SocialAuthCommon,
});
export type AppleAuthBody = z.infer<typeof AppleAuthInput>;

// POST /auth/google → TokenPair.
export const GoogleAuthInput = z.object({
  idToken: z.string().min(1),
  ...SocialAuthCommon,
});
export type GoogleAuthBody = z.infer<typeof GoogleAuthInput>;

// POST /auth/password/forgot → 204,
// whether or not the address has an account. `locale` is the email's language.
export const ForgotPasswordInput = z.object({
  email: LoginEmail,
  locale: LoginLocale,
});
export type ForgotPasswordBody = z.infer<typeof ForgotPasswordInput>;

/** A 6-digit code (reset, email verification), as sent: Latin digits only. */
export const ONE_TIME_CODE_LENGTH = 6;
export const OneTimeCodeInput = z.string().regex(/^\d{6}$/);

// POST /auth/password/reset (B1) → TokenPair (`isNewAccount: false`), signed
// in. The forgot email carries a 6-digit code (15 minutes, 5 tries, single
// use). Refusals, in the server's order: 429 limit; 400 WEAK_PASSWORD
// `params { reason, minLength, maxLength }` (spends no try); 400
// RESET_CODE_INVALID for every code failure; 403 ACCOUNT_LOCKED; 503
// AUTH_BUSY. The old `{ token, password }` shape is for links emailed
// before B1; this app never sends it.
export const ResetPasswordInput = z.object({
  email: LoginEmail,
  code: OneTimeCodeInput,
  newPassword: PasswordField,
});
export type ResetPasswordBody = z.infer<typeof ResetPasswordInput>;

// POST /auth/email/verify (B1) → 200 `{ emailVerified: true, session? }`.
// `session` comes only when the check unlinked an Apple / Google identity
// the provider had not vouched for: every session ended, and this is the
// caller's new one. Refusals: 400 OTP_INVALID, 400 OTP_EXPIRED, 429
// OTP_TOO_MANY_ATTEMPTS (no retryAfterSeconds: the code is gone; with it:
// the limit). POST /auth/email/verify/send (no body) → 204; 409
// EMAIL_ALREADY_VERIFIED, 429 OTP_RESEND_COOLDOWN `params.retryAfterSeconds`.
export const VerifyEmailInput = z.object({ code: OneTimeCodeInput });
export type VerifyEmailBody = z.infer<typeof VerifyEmailInput>;

// PATCH /me {fullName}, 2-120 characters: the name step after sign-up.
export const FULL_NAME_MIN_LENGTH = 2;
export const FULL_NAME_MAX_LENGTH = 120;
export const UpdateMyNameInput = z.object({
  fullName: SafeNameField(FULL_NAME_MIN_LENGTH, FULL_NAME_MAX_LENGTH),
});
export type UpdateMyNameBody = z.infer<typeof UpdateMyNameInput>;

// Re-consent / legal-screen accept path (POST /v1/me/consents). At least one
// doc version must be present; each is validated against the known-version
// whitelist server-side.
export const RecordConsentInput = z
  .object({
    termsVersion: z.string().trim().min(1).max(40).optional(),
    privacyVersion: z.string().trim().min(1).max(40).optional(),
    locale: z.enum(['en', 'ar']),
  })
  .refine((v) => v.termsVersion !== undefined || v.privacyVersion !== undefined, {
    message: 'At least one document version is required',
    path: ['termsVersion'],
  });
export type RecordConsentInput = z.infer<typeof RecordConsentInput>;

// PUT /v1/me/phone — the onboarding phone field. Not verified (no SMS).
export const SetPhoneInput = z.object({
  phone: EgyptPhone,
});
export type SetPhoneInput = z.infer<typeof SetPhoneInput>;

export interface PhoneView {
  phone: string;
  phoneVerified: boolean;
}

export const TokenPair = z.object({
  accessToken: z.string(),
  refreshToken: z.string(),
  expiresIn: z.number().int(),
  user: z.object({
    id: z.string(),
    role: z.enum(UserRoleValues),
    roleConfirmed: z.boolean(),
    locale: z.string(),
    // The account's legal name, null while it is not set; on every token
    // response (AUTH-CONTRACT.md). With isNewAccount it decides whether the
    // name step follows (src/lib/post-auth.ts): someone who quit before it
    // comes back with isNewAccount false and no name.
    // Kept optional on purpose: sessions stored by earlier builds (and
    // answers from a server older than the contract) have no such field, and
    // an absent name must not read as "no name" — it is left to isNewAccount.
    fullName: z.string().nullable().optional(),
    // Being added to TokenPair.user by the backend (2026-12-18). Optional so
    // older servers and stored sessions still parse; the reset sign-out
    // prompt shows it when sent and falls back to a line without it.
    email: z.string().nullable().optional(),
    // The account's plan (contract B4): FREE or PRO, and when it last
    // changed (null if never). Optional: admin sign-in, older servers and
    // sessions stored by earlier builds have neither. Read-only: plans are
    // hidden in the app (Pro will be sold through the app stores later), so
    // nothing shows or changes it; it is kept so every answer and stored
    // session still parses.
    plan: AccountPlanField.optional(),
    planChangedAt: z.string().nullable().optional(),
    // B1: false only for a password sign-up from this release on, until the
    // emailed code is entered. Optional in the shared schema (stored
    // sessions, older servers): absent reads as verified. The server
    // refuses an unverified account nothing; the app offers the check once,
    // after a password sign-up (src/lib/post-auth.ts).
    emailVerified: z.boolean().optional(),
    // B7: true on a guardian account (a parent or legal guardian who manages
    // a child's profile) while the server's guardian switch is on; absent
    // otherwise, so it disappears from the session when the switch goes off.
    guardian: z.boolean().optional(),
  }),
  // True only when THIS call created the account: password/signup,
  // password/login, apple, google and password/reset send it. An Apple or
  // Google sign-up for an existing account signs it in and answers false.
  isNewAccount: z.boolean().optional(),
  // Account deletion (server draft 1, 2027-01): true when this sign-in
  // brought back an account deleted within the last 30 days (an admin
  // restore sets it too). Absent from older servers and stored sessions.
  accountRestored: z.boolean().optional(),
  // With accountRestored: the day-7 step had already run, so open offers were
  // cancelled and applications withdrawn (ecc-backend #86). Optional.
  accountRestoredPartly: z.boolean().optional(),
});
export type TokenPair = z.infer<typeof TokenPair>;

/** GET /v1/me (B1): the same `user` object every token answer carries. */
export const MeView = TokenPair.shape.user;
export type MeView = z.infer<typeof MeView>;

export const VerifyEmailResult = z.object({
  emailVerified: z.literal(true),
  session: TokenPair.optional(),
});
export type VerifyEmailResult = z.infer<typeof VerifyEmailResult>;

// =============================================================================
// Account type after sign-up (B1). POST /auth/account-type → TokenPair (a
// fresh session): use it at once. Other refresh tokens are revoked only when
// the call writes something (the type, a referral seat); a repeat that writes
// nothing just issues the new pair. Set once: the same type again is 200 (no
// second referral seat; a TALENT with no redemption and no profile who sends
// a referralCode takes the seat then), another
// type is 409 ACCOUNT_TYPE_ALREADY_SET `params { type }`. GUARDIAN is 403
// ACCOUNT_TYPE_UNAVAILABLE `params { type: "GUARDIAN" }` while the server's
// guardian switch is off (B7); with it on, the answer has `user.guardian:
// true` and any referralCode is ignored. Talent only: the
// referral refusals (REFERRAL_CODE_REQUIRED, REFERRAL_CODE_INVALID
// `{ reason, pausedMessage? }`, EMAIL_NOT_ALLOWED) and the 429 limit, as
// the old POST /auth/role answered them; a producer's code is ignored.
// This app never calls POST /auth/role.
// =============================================================================
export const AccountTypeChoiceValues = ['TALENT', 'PRODUCER', 'GUARDIAN'] as const;
export type AccountTypeChoice = (typeof AccountTypeChoiceValues)[number];

export const AccountTypeInput = z.object({
  type: z.enum(AccountTypeChoiceValues),
  referralCode: ReferralCodeInput.optional(),
  deviceId: DeviceIdInput.optional(),
});
export type AccountTypeBody = z.infer<typeof AccountTypeInput>;
