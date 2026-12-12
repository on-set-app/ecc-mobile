import { z } from 'zod';
import { UserRoleValues } from '../enums';
import { SafeNameField } from './name';
import { EgyptPhone, toAsciiDigits } from './phone';

// =============================================================================
// Email + one-time code login (2026-11-02). Mirror of the backend's
// src/shared/dto/auth.ts. The address is the account key, so it is trimmed
// and lower-cased here, the same way the server does it.
// =============================================================================
export const LOGIN_EMAIL_MAX_LENGTH = 254;

export const LoginEmail = z.string().trim().toLowerCase().email().max(LOGIN_EMAIL_MAX_LENGTH);

export const LoginLocale = z.enum(['en', 'ar']);
export type LoginLocale = z.infer<typeof LoginLocale>;

export const OtpRequestInput = z.object({
  email: LoginEmail,
  // Language of the code email for an address with no account yet.
  locale: LoginLocale.optional(),
});
export type OtpRequestInput = z.infer<typeof OtpRequestInput>;

// =============================================================================
// Email status (round 4 set 2, SET2-CONTRACT.md §1.1). POST
// /v1/auth/email/status, anonymous: whether the address belongs to a finished
// account. Nothing else comes back — no role, no name — and nothing is sent.
// =============================================================================
export const EmailStatusInput = z.object({
  email: LoginEmail,
});
// eslint-disable-next-line @typescript-eslint/no-redeclare -- the port's schema + type pair
export type EmailStatusInput = z.infer<typeof EmailStatusInput>;

export const EmailStatusResult = z.object({
  exists: z.boolean(),
});
// eslint-disable-next-line @typescript-eslint/no-redeclare -- the port's schema + type pair
export type EmailStatusResult = z.infer<typeof EmailStatusResult>;

const OtpCode = z.preprocess(
  (v) => (typeof v === 'string' ? toAsciiDigits(v.trim()) : v),
  z.string().regex(/^\d{6}$/),
);

// =============================================================================
// Signup identity + consent (ON-SET Phase 3).
// -----------------------------------------------------------------------------
// User rows are created inside POST /auth/otp/verify, so the signup funnel
// rides that endpoint: with the `signup` block the server records versioned
// UserConsent rows and sets fullName in the same write that creates the
// account. An address with no account and no block gets SIGNUP_REQUIRED and
// the code stays usable, so the app collects name + consent and retries.
// =============================================================================
export const SignupConsentInput = z.object({
  termsVersion: z.string().trim().min(1).max(40),
  privacyVersion: z.string().trim().min(1).max(40),
  locale: z.enum(['en', 'ar']),
});
export type SignupConsentInput = z.infer<typeof SignupConsentInput>;

export const OtpVerifyInput = z.object({
  email: LoginEmail,
  code: OtpCode,
  signup: z
    .object({
      fullName: SafeNameField(2, 120),
      consent: SignupConsentInput,
    })
    .optional(),
});
export type OtpVerifyInput = z.infer<typeof OtpVerifyInput>;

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
  }),
  // Only on POST /auth/otp/verify: true when THIS call created the account.
  // Q2.4 (P-12, T-31) — used to tell the signup funnel apart from a silent
  // login into an already-registered number. `undefined` means unknown
  // (e.g. any other endpoint that returns a TokenPair) and must be treated
  // the same as "don't know", never coerced to true or false.
  // Round 4 set 2: the app no longer reads it. A sign-up verify that
  // finishes a half-made row answers false, and is still a sign-up.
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
