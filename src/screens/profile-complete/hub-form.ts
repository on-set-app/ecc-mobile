import type { z } from 'zod';

import { normalizeSocialInput, socialUrlToHandle } from '@/src/lib/social-links';
import { knowsValueLists } from '@/src/lib/value-lists';
import type { SocialLink, TalentPublicView } from '@/src/shared/dto/talent';
import type { UpdateTalentProfileInput } from '@/src/shared/dto/talent';
import {
  SocialPlatformValues,
  type BloodType,
  type BodyBuild,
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
// Up to 22 counted fields — G1: bio + Instagram + TikTok + Other profile (4);
// G2: 14 selects/texts + up to 4 toggles. fears / lookChanges chips and
// tattooLocation render but are NOT counted (prototype parity).
//
// Some rows only render for some talents (union membership is actors-only),
// so the denominator is DERIVED from the same applicability predicate the
// screen renders from — never a fixed 22. Otherwise a MODEL fills every
// visible field and reads "21 of 22" forever (review finding).
//
// UX phase B3a: travel moved to the availability editor, and build takes its
// place among the 14, only where the server knows the B3a lists (13 otherwise).
//
// Toggles are tri-state `boolean | null`: null = never answered (server NULL
// and untouched locally). A toggle counts once it is explicitly true OR
// false — the Yes/No selector always sets a boolean, so "answered" is
// simply `value !== null`.
// =============================================================================

/** Which conditionally-rendered hub rows apply to this talent. */
export interface HubApplicability {
  /** Union membership only makes sense for actors (plan §1.1). */
  unionMember: boolean;
  /** Build, and the B3a eye and hair colours, need a server that knows them. */
  newValueLists: boolean;
}

/** Single source of truth for the conditional rows — screen AND counts. */
export function hubApplicability(p: TalentPublicView): HubApplicability {
  return { unionMember: p.categories.includes('ACTOR'), newValueLists: knowsValueLists(p) };
}

export const HUB_G1_TOTAL = 4;
/** 13 selects/texts + the 3 unconditional toggles (tattoo, braces, passport). */
const HUB_G2_BASE_TOTAL = 16;

export function hubG2Total(a: HubApplicability): number {
  return HUB_G2_BASE_TOTAL + (a.unionMember ? 1 : 0) + (a.newValueLists ? 1 : 0);
}

export function hubTotalFields(a: HubApplicability): number {
  return HUB_G1_TOTAL + hubG2Total(a);
}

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
  // --- G2: appearance & details (13 selects/texts + build) ---------------
  skinTone: SkinTone | null;
  clothingSize: ClothingSize | null;
  /** Raw digits; validated 20–60 EU at save time. */
  shoeSizeEu: string;
  hairColor: HairColor | null;
  hairTexture: HairTexture | null;
  hairLength: HairLength | null;
  eyeColor: EyeColor | null;
  build: BodyBuild | null;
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
    build: p.build ?? null,
    eyewear: p.eyewear,
    // Owner-only keys (B2): /talents/me always sends them; absent reads as unset.
    bloodType: p.bloodType ?? null,
    maritalStatus: p.maritalStatus ?? null,
    educationLevel: p.educationLevel ?? null,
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

/** Immutable add/remove of one multi-select chip, canonical order preserved. */
export function toggleChip<T extends string>(
  canonical: ReadonlyArray<T>,
  selected: ReadonlyArray<T>,
  chip: T,
): T[] {
  const next = selected.includes(chip)
    ? selected.filter((c) => c !== chip)
    : [...selected, chip];
  return canonical.filter((c) => next.includes(c));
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

export function countHubFields(f: HubFormState, a: HubApplicability): HubFieldCounts {
  const g1Checks = [
    f.bio.trim() !== '',
    f.instagram.trim() !== '',
    f.tiktok.trim() !== '',
    f.other.trim() !== '',
  ];
  const g2Checks = [
    // 13 selects / texts (+ build where the server knows it)
    f.skinTone !== null,
    f.clothingSize !== null,
    parseShoeSize(f.shoeSizeEu) !== null,
    f.hairColor !== null,
    f.hairTexture !== null,
    f.hairLength !== null,
    f.eyeColor !== null,
    ...(a.newValueLists ? [f.build !== null] : []),
    f.eyewear !== null,
    f.bloodType !== null,
    f.maritalStatus !== null,
    f.educationLevel !== null,
    f.allergies.trim() !== '',
    f.scars.trim() !== '',
    // Toggles — count once explicitly answered Yes OR No. The union row is
    // counted only when it renders, so the denominator always matches.
    f.hasTattoo !== null,
    f.hasBraces !== null,
    ...(a.unionMember ? [f.isUnionMember !== null] : []),
    f.hasPassport !== null,
  ];
  const g1 = g1Checks.filter(Boolean).length;
  const g2 = g2Checks.filter(Boolean).length;
  return { g1, g2, total: g1 + g2 };
}

/**
 * i18n key for the hub's OWN label of each social slot. The generic
 * `profile.social.platform.*` keys name the platform ("Website") — the hub
 * labels the same input "Other profile", so an error message built from the
 * platform key names a field the user never saw (review finding).
 */
export const HUB_SOCIAL_LABEL_KEYS: Readonly<Record<HubSocialPlatform, string>> = {
  INSTAGRAM: 'hub.field.instagram',
  TIKTOK: 'hub.field.tiktok',
  WEBSITE: 'hub.field.other',
};

/** EN fallbacks for HUB_SOCIAL_LABEL_KEYS — keep in step with the screen. */
export const HUB_SOCIAL_LABELS_EN: Readonly<Record<HubSocialPlatform, string>> = {
  INSTAGRAM: 'Instagram',
  TIKTOK: 'TikTok',
  WEBSITE: 'Other profile',
};

/** Hub social inputs whose non-empty text can't produce a valid link. */
export function invalidHubSocialPlatforms(f: HubFormState): HubSocialPlatform[] {
  const checks: ReadonlyArray<[HubSocialPlatform, string]> = [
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
 * Emit a nullable text field only when it actually changed. Clearing a
 * previously-set value sends an explicit `null` (the Update schema fields
 * are `.nullish()`, and null ERASES server-side); a field that was already
 * empty stays out of the patch entirely.
 */
function textPatch(next: string, previous: string | null): string | null | undefined {
  const value = next.trim();
  // Compare trimmed-to-trimmed so an untrimmed stored value never looks like
  // an edit the user didn't make.
  if (value === (previous ?? '').trim()) return undefined;
  return value === '' ? null : value;
}

/**
 * Build the PATCH body with ONLY changed fields.
 *
 * Clearing IS supported: every clearable text/number field emits an explicit
 * `null` once a previously-set value is deleted, so the hub never reports
 * "Profile saved." over a silently discarded edit (review finding). Enum
 * chips stay select-only (no deselect affordance), so they only ever add or
 * replace. fears/lookChanges are full-array replaces and may go to [].
 */
export function buildHubPatch(
  profile: TalentPublicView,
  f: HubFormState,
  /**
   * Freshest server socialLinks, re-fetched at save time. Hub slots merge
   * over THESE so a link added from another screen while the hub was open
   * survives the save; the rest of the patch still diffs against the
   * snapshot the user actually edited.
   */
  currentSocialLinks: readonly SocialLink[] = profile.socialLinks,
): HubPatchResult {
  const initial = hubFormFromProfile(profile);
  const payload: HubPatchPayload = {};

  // `bio` is `.optional()` (not nullish) on the shared schema, so clearing
  // sends '' — the server writes it verbatim and the view reads back ''.
  const bio = f.bio.trim();
  if (bio !== (profile.bio ?? '').trim()) payload.bio = bio;

  const socialsChanged = (['instagram', 'tiktok', 'other'] as const).some(
    (k) => f[k].trim() !== initial[k].trim(),
  );
  if (socialsChanged) payload.socialLinks = mergeHubSocialLinks(currentSocialLinks, f);

  if (f.skinTone !== null && f.skinTone !== profile.skinTone) payload.skinTone = f.skinTone;
  if (f.clothingSize !== null && f.clothingSize !== profile.clothingSize) {
    payload.clothingSize = f.clothingSize;
  }
  // Empty clears; a non-empty entry that doesn't parse is left alone (the
  // screen blocks save on it, so it can never be a deliberate clear).
  const shoe = parseShoeSize(f.shoeSizeEu);
  if (f.shoeSizeEu.trim() === '') {
    if (profile.shoeSizeEu !== null) payload.shoeSizeEu = null;
  } else if (shoe !== null && shoe !== profile.shoeSizeEu) {
    payload.shoeSizeEu = shoe;
  }
  if (f.hairColor !== null && f.hairColor !== profile.hairColor) payload.hairColor = f.hairColor;
  if (f.hairTexture !== null && f.hairTexture !== profile.hairTexture) {
    payload.hairTexture = f.hairTexture;
  }
  if (f.hairLength !== null && f.hairLength !== profile.hairLength) {
    payload.hairLength = f.hairLength;
  }
  if (f.eyeColor !== null && f.eyeColor !== profile.eyeColor) payload.eyeColor = f.eyeColor;
  if (f.build !== null && f.build !== (profile.build ?? null)) payload.build = f.build;
  if (f.eyewear !== null && f.eyewear !== profile.eyewear) payload.eyewear = f.eyewear;
  if (f.bloodType !== null && f.bloodType !== profile.bloodType) payload.bloodType = f.bloodType;
  if (f.maritalStatus !== null && f.maritalStatus !== profile.maritalStatus) {
    payload.maritalStatus = f.maritalStatus;
  }
  if (f.educationLevel !== null && f.educationLevel !== profile.educationLevel) {
    payload.educationLevel = f.educationLevel;
  }

  const allergies = textPatch(f.allergies, profile.allergies ?? null);
  if (allergies !== undefined) payload.allergies = allergies;
  const scars = textPatch(f.scars, profile.scars);
  if (scars !== undefined) payload.scars = scars;

  if (f.hasTattoo !== null && f.hasTattoo !== profile.hasTattoo) payload.hasTattoo = f.hasTattoo;
  // Only meaningful alongside hasTattoo = true; answering "No" clears the
  // location server-side, so the hub never sends it in that case.
  if (f.hasTattoo === true) {
    const tattooLocation = textPatch(f.tattooLocation, profile.tattooLocation);
    if (tattooLocation !== undefined) payload.tattooLocation = tattooLocation;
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
