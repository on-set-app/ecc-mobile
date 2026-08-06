import type { z } from 'zod';

import { normalizeSocialInput, socialUrlToHandle } from '@/src/lib/social-links';
import type { SocialLink, TalentPublicView } from '@/src/shared/dto/talent';
import type { UpdateTalentProfileInput } from '@/src/shared/dto/talent';
import {
  SocialPlatformValues,
  type BloodType,
  type ClothingSize,
  type EducationLevel,
  type EyeColor,
  type Eyewear,
  type HairColor,
  type HairLength,
  type HairTexture,
  type MaritalStatus,
  type SkinTone,
  type SocialPlatform,
  type TravelReadiness,
} from '@/src/shared/enums';
import {
  FEAR_CHIPS,
  LOOK_CHANGE_CHIPS,
  type FearChip,
  type LookChangeChip,
} from '@/src/shared/taxonomy/attributes';

// =============================================================================
// Complete-profile hub form model (ON-SET Phase 4).
// -----------------------------------------------------------------------------
// 22 counted fields — G1: bio + Instagram + TikTok + Other profile (4);
// G2: 14 selects/texts + 4 toggles. fears / lookChanges chips and
// tattooLocation render but are NOT counted (prototype parity).
//
// Toggles are tri-state `boolean | null`: null = never provided (server
// NULL and untouched locally). A toggle counts once it is explicitly true
// OR false — flipping the Switch always sets a boolean, so "touched" is
// simply `value !== null`.
// =============================================================================

export const HUB_TOTAL_FIELDS = 22;
export const HUB_G1_TOTAL = 4;
export const HUB_G2_TOTAL = 18;

export const BIO_SOFT_MAX = 150; // UI guidance only — server allows 500
export const BIO_HARD_MAX = 500;
export const SHOE_SIZE_MIN = 20;
export const SHOE_SIZE_MAX = 60;

/** The three platforms whose entries the hub owns inside socialLinks. */
export const HUB_SOCIAL_PLATFORMS = ['INSTAGRAM', 'TIKTOK', 'WEBSITE'] as const;
export type HubSocialPlatform = (typeof HUB_SOCIAL_PLATFORMS)[number];

export interface HubFormState {
  // --- G1: contact & bio -------------------------------------------------
  bio: string;
  /** Raw text per hub social input (@handle / handle / URL). */
  instagram: string;
  tiktok: string;
  /** "Other profile" — stored on the WEBSITE platform slot. */
  other: string;
  // --- G2: appearance & details (14 selects/texts) -----------------------
  skinTone: SkinTone | null;
  clothingSize: ClothingSize | null;
  /** Raw digits; validated 20–60 EU at save time. */
  shoeSizeEu: string;
  hairColor: HairColor | null;
  hairTexture: HairTexture | null;
  hairLength: HairLength | null;
  eyeColor: EyeColor | null;
  travelReadiness: TravelReadiness | null;
  eyewear: Eyewear | null;
  bloodType: BloodType | null;
  maritalStatus: MaritalStatus | null;
  educationLevel: EducationLevel | null;
  allergies: string;
  scars: string;
  // --- G2: 4 toggles (tri-state) -----------------------------------------
  hasTattoo: boolean | null;
  /** Conditional on hasTattoo === true; not counted separately. */
  tattooLocation: string;
  hasBraces: boolean | null;
  isUnionMember: boolean | null;
  hasPassport: boolean | null;
  // --- Rendered but NOT counted ------------------------------------------
  fears: FearChip[];
  lookChanges: LookChangeChip[];
}

export function hubFormFromProfile(p: TalentPublicView): HubFormState {
  const socialRaw: Record<HubSocialPlatform, string> = {
    INSTAGRAM: '',
    TIKTOK: '',
    WEBSITE: '',
  };
  for (const link of p.socialLinks) {
    if ((HUB_SOCIAL_PLATFORMS as readonly string[]).includes(link.platform)) {
      socialRaw[link.platform as HubSocialPlatform] = socialUrlToHandle(link);
    }
  }
  return {
    bio: p.bio ?? '',
    instagram: socialRaw.INSTAGRAM,
    tiktok: socialRaw.TIKTOK,
    other: socialRaw.WEBSITE,
    skinTone: p.skinTone,
    clothingSize: p.clothingSize,
    shoeSizeEu: p.shoeSizeEu !== null ? String(p.shoeSizeEu) : '',
    hairColor: p.hairColor,
    hairTexture: p.hairTexture,
    hairLength: p.hairLength,
    eyeColor: p.eyeColor,
    travelReadiness: p.travelReadiness,
    eyewear: p.eyewear,
    bloodType: p.bloodType,
    maritalStatus: p.maritalStatus,
    educationLevel: p.educationLevel,
    allergies: p.allergies ?? '',
    scars: p.scars ?? '',
    hasTattoo: p.hasTattoo,
    tattooLocation: p.tattooLocation ?? '',
    hasBraces: p.hasBraces,
    isUnionMember: p.isUnionMember,
    hasPassport: p.hasPassport,
    // Keep only canonical chips — tolerate unknown server values.
    fears: FEAR_CHIPS.filter((c) => p.fears.includes(c)),
    lookChanges: LOOK_CHANGE_CHIPS.filter((c) => p.lookChanges.includes(c)),
  };
}

/** Parsed EU shoe size, or null when empty / not an int / out of range. */
export function parseShoeSize(raw: string): number | null {
  const trimmed = raw.trim();
  if (trimmed === '') return null;
  const n = Number.parseInt(trimmed, 10);
  if (!Number.isFinite(n) || String(n) !== trimmed) return null;
  return n >= SHOE_SIZE_MIN && n <= SHOE_SIZE_MAX ? n : null;
}

/** Non-empty input that does NOT parse to a valid 20–60 size. */
export function isShoeSizeInvalid(raw: string): boolean {
  return raw.trim() !== '' && parseShoeSize(raw) === null;
}

export interface HubFieldCounts {
  g1: number;
  g2: number;
  total: number;
}

export function countHubFields(f: HubFormState): HubFieldCounts {
  const g1Checks = [
    f.bio.trim() !== '',
    f.instagram.trim() !== '',
    f.tiktok.trim() !== '',
    f.other.trim() !== '',
  ];
  const g2Checks = [
    // 14 selects / texts
    f.skinTone !== null,
    f.clothingSize !== null,
    parseShoeSize(f.shoeSizeEu) !== null,
    f.hairColor !== null,
    f.hairTexture !== null,
    f.hairLength !== null,
    f.eyeColor !== null,
    f.travelReadiness !== null,
    f.eyewear !== null,
    f.bloodType !== null,
    f.maritalStatus !== null,
    f.educationLevel !== null,
    f.allergies.trim() !== '',
    f.scars.trim() !== '',
    // 4 toggles — count once explicitly set true OR false
    f.hasTattoo !== null,
    f.hasBraces !== null,
    f.isUnionMember !== null,
    f.hasPassport !== null,
  ];
  const g1 = g1Checks.filter(Boolean).length;
  const g2 = g2Checks.filter(Boolean).length;
  return { g1, g2, total: g1 + g2 };
}

/** Hub social inputs whose non-empty text can't produce a valid link. */
export function invalidHubSocialPlatforms(f: HubFormState): SocialPlatform[] {
  const checks: ReadonlyArray<[SocialPlatform, string]> = [
    ['INSTAGRAM', f.instagram],
    ['TIKTOK', f.tiktok],
    ['WEBSITE', f.other],
  ];
  return checks
    .filter(([platform, raw]) => raw.trim() !== '' && normalizeSocialInput(platform, raw) === null)
    .map(([platform]) => platform);
}

/**
 * Merge-preserve socials (plan §6.1): keep every non-hub platform entry
 * untouched, replace the three hub-owned slots from the current inputs.
 * Emitted in canonical platform order.
 */
export function mergeHubSocialLinks(
  existing: readonly SocialLink[],
  f: HubFormState,
): SocialLink[] {
  const byPlatform = new Map<SocialPlatform, string>();
  for (const link of existing) {
    if (!(HUB_SOCIAL_PLATFORMS as readonly string[]).includes(link.platform)) {
      byPlatform.set(link.platform, link.url);
    }
  }
  const inputs: ReadonlyArray<[HubSocialPlatform, string]> = [
    ['INSTAGRAM', f.instagram],
    ['TIKTOK', f.tiktok],
    ['WEBSITE', f.other],
  ];
  for (const [platform, raw] of inputs) {
    const value = raw.trim();
    if (value === '') continue;
    const url = normalizeSocialInput(platform, value);
    if (url !== null) byPlatform.set(platform, url);
  }
  return SocialPlatformValues.filter((p) => byPlatform.has(p)).map((p) => ({
    platform: p,
    url: byPlatform.get(p) as string,
  }));
}

export type HubPatchPayload = z.input<typeof UpdateTalentProfileInput>;

export interface HubPatchResult {
  payload: HubPatchPayload;
  hasChanges: boolean;
}

function sameSet(a: readonly string[], b: readonly string[]): boolean {
  if (a.length !== b.length) return false;
  const set = new Set(b);
  return a.every((v) => set.has(v));
}

/**
 * Build the PATCH body with ONLY changed fields. Clearing is intentionally
 * not supported (Update schema fields are optional, not nullable) — the hub
 * only ever adds or replaces values; fears/lookChanges are full-array
 * replaces and may go to [].
 */
export function buildHubPatch(
  profile: TalentPublicView,
  f: HubFormState,
): HubPatchResult {
  const initial = hubFormFromProfile(profile);
  const payload: HubPatchPayload = {};

  const bio = f.bio.trim();
  if (bio !== '' && bio !== (profile.bio ?? '')) payload.bio = bio;

  const socialsChanged = (['instagram', 'tiktok', 'other'] as const).some(
    (k) => f[k].trim() !== initial[k].trim(),
  );
  if (socialsChanged) payload.socialLinks = mergeHubSocialLinks(profile.socialLinks, f);

  if (f.skinTone !== null && f.skinTone !== profile.skinTone) payload.skinTone = f.skinTone;
  if (f.clothingSize !== null && f.clothingSize !== profile.clothingSize) {
    payload.clothingSize = f.clothingSize;
  }
  const shoe = parseShoeSize(f.shoeSizeEu);
  if (shoe !== null && shoe !== profile.shoeSizeEu) payload.shoeSizeEu = shoe;
  if (f.hairColor !== null && f.hairColor !== profile.hairColor) payload.hairColor = f.hairColor;
  if (f.hairTexture !== null && f.hairTexture !== profile.hairTexture) {
    payload.hairTexture = f.hairTexture;
  }
  if (f.hairLength !== null && f.hairLength !== profile.hairLength) {
    payload.hairLength = f.hairLength;
  }
  if (f.eyeColor !== null && f.eyeColor !== profile.eyeColor) payload.eyeColor = f.eyeColor;
  if (f.travelReadiness !== null && f.travelReadiness !== profile.travelReadiness) {
    payload.travelReadiness = f.travelReadiness;
  }
  if (f.eyewear !== null && f.eyewear !== profile.eyewear) payload.eyewear = f.eyewear;
  if (f.bloodType !== null && f.bloodType !== profile.bloodType) payload.bloodType = f.bloodType;
  if (f.maritalStatus !== null && f.maritalStatus !== profile.maritalStatus) {
    payload.maritalStatus = f.maritalStatus;
  }
  if (f.educationLevel !== null && f.educationLevel !== profile.educationLevel) {
    payload.educationLevel = f.educationLevel;
  }

  const allergies = f.allergies.trim();
  if (allergies !== '' && allergies !== (profile.allergies ?? '')) payload.allergies = allergies;
  const scars = f.scars.trim();
  if (scars !== '' && scars !== (profile.scars ?? '')) payload.scars = scars;

  if (f.hasTattoo !== null && f.hasTattoo !== profile.hasTattoo) payload.hasTattoo = f.hasTattoo;
  const tattooLocation = f.tattooLocation.trim();
  if (
    f.hasTattoo === true &&
    tattooLocation !== '' &&
    tattooLocation !== (profile.tattooLocation ?? '')
  ) {
    payload.tattooLocation = tattooLocation;
  }
  if (f.hasBraces !== null && f.hasBraces !== profile.hasBraces) payload.hasBraces = f.hasBraces;
  if (f.isUnionMember !== null && f.isUnionMember !== profile.isUnionMember) {
    payload.isUnionMember = f.isUnionMember;
  }
  if (f.hasPassport !== null && f.hasPassport !== profile.hasPassport) {
    payload.hasPassport = f.hasPassport;
  }

  if (!sameSet(f.fears, profile.fears)) payload.fears = [...f.fears];
  if (!sameSet(f.lookChanges, profile.lookChanges)) payload.lookChanges = [...f.lookChanges];

  return { payload, hasChanges: Object.keys(payload).length > 0 };
}
