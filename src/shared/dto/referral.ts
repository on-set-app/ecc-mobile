import { z } from 'zod';

// =============================================================================
// Talent referral program (docs/referral/CONTRACT.md). Hand-port of the
// backend's src/shared/dto/referral.ts (zod 3 there, zod 4 here): field names,
// enum values and limits must match the contract byte for byte.
// -----------------------------------------------------------------------------
// Producers sign up exactly as before; only a TALENT's POST /auth/account-type (B1) carries
// `referralCode`. The server switch (`talentReferralRequired`) stays off until
// the owner turns it on, and an app that cannot read it assumes it is off.
// =============================================================================

// --- §1 Codes ----------------------------------------------------------------

/** Personal codes draw from these 31 symbols (no 0/O/1/I/L). */
export const REFERRAL_CODE_ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
export const PERSONAL_REFERRAL_CODE_LENGTH = 8;
export const CAMPAIGN_REFERRAL_CODE_MIN_LENGTH = 4;
export const CAMPAIGN_REFERRAL_CODE_MAX_LENGTH = 24;
/** `AccountTypeInput.referralCode` limit, before server-side normalisation. */
export const REFERRAL_CODE_INPUT_MAX_LENGTH = 40;
/** `AccountTypeInput.deviceId` limit. */
export const REFERRAL_DEVICE_ID_MAX_LENGTH = 128;
/** The prefix a personal code is shown with (`ONSET-7KQ4M2XA`). */
export const REFERRAL_DISPLAY_PREFIX = 'ONSET';
/** Invite links: `https://on-set.app/i/<normalised code>`. */
export const REFERRAL_LINK_BASE_URL = 'https://on-set.app/i/';

/** Personal seats: start at 5, +1 per qualified invitee while below 20. */
export const PERSONAL_REFERRAL_SEATS_START = 5;
export const PERSONAL_REFERRAL_SEATS_CAP = 20;

const SEPARATORS = /[\s\-_]/g;
const LEADING_PREFIX = new RegExp(`^${REFERRAL_DISPLAY_PREFIX}`);

/**
 * The one normaliser (§1): trim, upper-case, drop spaces, `-`, `_`, and a
 * leading `ONSET` prefix. `onset-7kq4 m2xa` → `7KQ4M2XA`;
 * `AUC-THEATRE` → `AUCTHEATRE`.
 */
export function normalizeReferralCode(raw: string): string {
  return raw.trim().toUpperCase().replace(SEPARATORS, '').replace(LEADING_PREFIX, '');
}

export const ReferralKindValues = ['PERSONAL', 'CAMPAIGN'] as const;
export type ReferralKind = (typeof ReferralKindValues)[number];

export const ReferralCodeStatusValues = ['ACTIVE', 'PAUSED', 'REVOKED'] as const;
export type ReferralCodeStatus = (typeof ReferralCodeStatusValues)[number];

// --- §2 Settings -------------------------------------------------------------

export const LocalizedReferralMessage = z.object({
  en: z.string(),
  ar: z.string(),
});
export type LocalizedReferralMessage = z.infer<typeof LocalizedReferralMessage>;

/** `GET /v1/public/signup-config` — anonymous, cacheable 60 s. */
export const SignupConfig = z.object({
  talentReferralRequired: z.boolean(),
  referralsPaused: z.boolean(),
  referralsPausedMessage: LocalizedReferralMessage.nullable(),
});
export type SignupConfig = z.infer<typeof SignupConfig>;

/** What an app that cannot read the switch assumes (§2). */
export const DEFAULT_SIGNUP_CONFIG: SignupConfig = {
  talentReferralRequired: false,
  referralsPaused: false,
  referralsPausedMessage: null,
};

// --- §3 Checking a code ------------------------------------------------------

export const ReferralInvalidReasonValues = [
  'NOT_FOUND',
  'USED_UP',
  'EXPIRED',
  'REVOKED',
  'PAUSED',
] as const;
export type ReferralInvalidReason = (typeof ReferralInvalidReasonValues)[number];

export const ReferralCheckValid = z.object({
  valid: z.literal(true),
  code: z.string(),
  displayCode: z.string(),
  kind: z.enum(ReferralKindValues),
  inviterFirstName: z.string().nullable(),
  inviterPhotoUrl: z.string().nullable(),
  partnerName: z.string().nullable(),
});
export type ReferralCheckValid = z.infer<typeof ReferralCheckValid>;

export const ReferralCheckInvalid = z.object({
  valid: z.literal(false),
  reason: z.enum(ReferralInvalidReasonValues),
  pausedMessage: LocalizedReferralMessage.nullish(),
});
export type ReferralCheckInvalid = z.infer<typeof ReferralCheckInvalid>;

/** `GET /v1/referrals/:code` — anonymous, reserves nothing. */
export const ReferralCheckResult = z.discriminatedUnion('valid', [
  ReferralCheckValid,
  ReferralCheckInvalid,
]);
export type ReferralCheckResult = z.infer<typeof ReferralCheckResult>;

/** `details` of a 400 REFERRAL_CODE_INVALID from POST /auth/account-type (§4; B1). */
export const ReferralInvalidDetails = z.object({
  reason: z.enum(ReferralInvalidReasonValues),
  pausedMessage: LocalizedReferralMessage.nullish(),
});
export type ReferralInvalidDetails = z.infer<typeof ReferralInvalidDetails>;

// --- §5 The talent's own referrals -------------------------------------------

export const ReferralInviteeStatusValues = ['JOINED', 'PROFILE_DONE', 'VERIFIED'] as const;
export type ReferralInviteeStatus = (typeof ReferralInviteeStatusValues)[number];

/** Newest first, at most this many. */
export const OWN_REFERRAL_INVITEES_MAX = 100;

export const ReferralInvitee = z.object({
  id: z.string(),
  /** Null when the invitee has not given a name yet; the app shows a generic label. */
  firstName: z.string().nullable(),
  photoUrl: z.string().nullable(),
  joinedAt: z.string(),
  status: z.enum(ReferralInviteeStatusValues),
});
export type ReferralInvitee = z.infer<typeof ReferralInvitee>;

/** `GET /v1/me/referrals` — talent only; creates the personal code. */
export const OwnReferrals = z.object({
  code: z.string(),
  displayCode: z.string(),
  link: z.string(),
  status: z.enum(ReferralCodeStatusValues),
  seatsTotal: z.number().int().min(0),
  seatsUsed: z.number().int().min(0),
  seatsLeft: z.number().int().min(0),
  seatsCap: z.number().int().min(0),
  qualifiedCount: z.number().int().min(0),
  foundingTalent: z.boolean(),
  invitees: z.array(ReferralInvitee).max(OWN_REFERRAL_INVITEES_MAX),
});
export type OwnReferrals = z.infer<typeof OwnReferrals>;

// --- §6 Rewards --------------------------------------------------------------

/** Data of the REFERRAL_SEAT_EARNED notification. */
export const ReferralSeatEarnedData = z.object({
  seatsLeft: z.number().int().min(0),
});
export type ReferralSeatEarnedData = z.infer<typeof ReferralSeatEarnedData>;
