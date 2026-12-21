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

// The versioned consent a sign-up carries (ON-SET Phase 3). Taken by
// continuing on the join screen: "By continuing, you agree to the Terms and
// Privacy Policy". The versions are LEGAL_DOC_VERSIONS.
export const SignupConsentInput = z.object({
  termsVersion: z.string().trim().min(1).max(40),
  privacyVersion: z.string().trim().min(1).max(40),
  locale: LoginLocale,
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
// 409 EMAIL_IN_USE (email), 400 WEAK_PASSWORD (password), and the referral
// refusals POST /auth/role answers (talent only, while the switch is on).
export const PasswordSignupInput = z.object({
  email: LoginEmail,
  password: PasswordField,
  role: SignupRoleInput,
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

// What Apple and Google sign-ins share. `role`, `referralCode` and `consent`
// travel on a sign-up only; a sign-in with no account answers 404
// ACCOUNT_NOT_FOUND, and a sign-up for an existing account signs it in.
// 503 AUTH_PROVIDER_NOT_CONFIGURED while the server's Apple / Google ids are unset.
const SocialAuthCommon = {
  intent: SocialAuthIntent,
  fullName: z.string().trim().max(120).optional(),
  role: SignupRoleInput.optional(),
  referralCode: ReferralCodeInput.optional(),
  deviceId: DeviceIdInput.optional(),
  consent: SignupConsentInput.optional(),
};

// POST /auth/apple → TokenPair.
// `rawNonce` is the value whose SHA-256 went to Apple as the request nonce.
export const AppleAuthInput = z.object({
  identityToken: z.string().min(1),
  rawNonce: z.string().min(1),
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

// POST /auth/password/reset →
// TokenPair (signed in). Every error is a 400: RESET_TOKEN_EXPIRED (unused
// but over 60 minutes old), RESET_TOKEN_INVALID (unknown or already used),
// WEAK_PASSWORD.
export const ResetPasswordInput = z.object({
  token: z.string().min(1),
  password: PasswordField,
});
export type ResetPasswordBody = z.infer<typeof ResetPasswordInput>;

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
    // sessions stored by earlier builds have neither; read as FREE.
    plan: AccountPlanField.optional(),
    planChangedAt: z.string().nullable().optional(),
  }),
  // True only when THIS call created the account: password/signup,
  // password/login, apple, google and password/reset send it. An Apple or
  // Google sign-up for an existing account signs it in and answers false.
  isNewAccount: z.boolean().optional(),
});
export type TokenPair = z.infer<typeof TokenPair>;

export const RefreshInput = z.object({
  refreshToken: z.string().min(1),
});
export type RefreshInput = z.infer<typeof RefreshInput>;

type SelectableRole = Exclude<(typeof UserRoleValues)[number], 'ADMIN'>;
const SelectableRoleValues = UserRoleValues.filter(
  (r): r is SelectableRole => r !== 'ADMIN',
) as [SelectableRole, ...SelectableRole[]];

// Account types confirmable from the Phase 3 welcome screen. KID_TALENT is
// deliberately absent until the Phase 10 guardian flow ships — the input
// boundary is the kid-funnel gate.
const ConfirmableAccountTypeValues = ['ADULT_TALENT', 'AGENT_CLIENT'] as const;

export const SetRoleInput = z
  .object({
    role: z.enum(SelectableRoleValues),
    accountType: z.enum(ConfirmableAccountTypeValues).optional(),
    // Talent referral program (docs/referral/CONTRACT.md §4). Read for TALENT
    // only; normalised server-side. Producers never send them.
    referralCode: z.string().max(REFERRAL_CODE_INPUT_MAX_LENGTH).optional(),
    deviceId: z.string().max(REFERRAL_DEVICE_ID_MAX_LENGTH).optional(),
  })
  .superRefine((data, ctx) => {
    if (data.accountType === undefined) return;
    const expected = data.role === 'TALENT' ? 'ADULT_TALENT' : 'AGENT_CLIENT';
    if (data.accountType !== expected) {
      ctx.addIssue({
        code: 'custom',
        path: ['accountType'],
        message: `accountType ${data.accountType} does not match role ${data.role}`,
      });
    }
  });
export type SetRoleInput = z.infer<typeof SetRoleInput>;
