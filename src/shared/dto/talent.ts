import { z } from 'zod';
import { TRUST_LADDER_MAX } from '../constants/trust';
import { CALENDAR_DAY_PATTERN, PLATFORM_TIMEZONE } from '../constants/schedule';
import {
  ActingGenreValues,
  AvailabilityStatusInputValues,
  BloodTypeValues,
  BodyBuildValues,
  BrandCategoryValues,
  ClothingSizeValues,
  ContentTypeValues,
  CreditBillingValues,
  DialectValues,
  TalentCountFilterValues,
  TalentSearchLanguageValues,
  TalentSearchSortValues,
  EducationLevelValues,
  ExperienceLevelValues,
  EyeColorValues,
  EyewearValues,
  FacialHairValues,
  GenderIdentityValues,
  GenderValues,
  HairColorValues,
  HairLengthValues,
  HairTextureValues,
  IndustryValues,
  LocationPrecisionValues,
  MaritalStatusValues,
  ModelingPreferenceValues,
  ProfileTabValues,
  ProfileVisibilityInputValues,
  RolePreferenceValues,
  SkinToneValues,
  StoredGenderValues,
  SocialPlatformValues,
  normalizeTalentCategories,
  TalentCategoryInputValues,
  TalentCategoryValues,
  TalentPromptValues,
  TalentSpecializationValues,
  TravelReadinessInputValues,
  WorkScheduleValues,
  type SocialPlatform,
} from '../enums';

import { EgyptGovernorates } from '../taxonomy/egypt';
import { FEAR_CHIPS, LOOK_CHANGE_CHIPS } from '../taxonomy/attributes';
import { isCountryCode } from '../taxonomy/countries';
import { NOT_OPEN_TO_CHIPS } from '../taxonomy/profile';
import { TalentCategoryField } from './category';
import { GuardianConsentStatusValues } from './guardian';
import { MediaAssetView } from './media';
import { SafeNameField } from './name';
import { shiftCalendarDay } from '../enums/value-mapping';
import { TalentSearchCriteriaFields } from './role-criteria';

// =============================================================================
// Structured skills (ON-SET Phase 3) — a skill's permanent stored value from
// the admin-managed taxonomy, optional per-skill proficiency level where the
// skill's section defines a scale. Stored in TalentProfile.skillsDetailed
// (jsonb); the backend mirrors the bare skill values into the legacy
// `skills` String[] on every write.
//
// Production round 3 (decision 4): the taxonomy is database data, so this
// DTO checks shape only (cap + duplicates). The server validates each pick
// against the live taxonomy (known skill, level on its scale, no new
// archived picks).
// =============================================================================

export const TALENT_SKILLS_DETAILED_MAX = 40;

/**
 * Round 4 set 3 (B2, SET3-CONTRACT §2.2): `level` is `.nullable().optional()`.
 *   string  — the level's stored `value` on the section's scale
 *   null    — clears a stored level
 *   absent  — BACKGROUND/LICENCE sections: keeps the stored level (a set-2
 *             build drops levels on scales it does not know); LANG/PRO: no
 *             level, as before
 * Mobile sends null only for a BACKGROUND/LICENCE pick with no level
 * (skillPicksForSave), so an old server — which has no such sections and
 * rejects null — never receives one.
 */
export const SkillPick = z.object({
  skill: z.string().trim().min(1),
  level: z.string().trim().min(1).nullable().optional(),
});
export type SkillPick = z.infer<typeof SkillPick>;

export const SkillsDetailedInput = z
  .array(SkillPick)
  .max(TALENT_SKILLS_DETAILED_MAX)
  .superRefine((picks, ctx) => {
    const seen = new Set<string>();
    picks.forEach((pick, index) => {
      if (seen.has(pick.skill)) {
        ctx.addIssue({
          code: 'custom',
          path: [index, 'skill'],
          message: `duplicate skill ${pick.skill}`,
        });
      }
      seen.add(pick.skill);
    });
  });
export type SkillsDetailedInput = z.infer<typeof SkillsDetailedInput>;

// =============================================================================
// Social links — talent-managed row of external profiles, shown as an icon
// row on the public profile. Stored as an ordered jsonb array; PATCH
// semantics are full-array replace (same as skills/languages).
// =============================================================================

/**
 * Round 4 set 3: LINKEDIN (contract §5.1; confirmed by the backend, PR #21)
 * is offered by the talent and producer editors. The switch stays one line.
 */
export const LINKEDIN_EDITABLE = true;

/** The platforms an editor offers (talent and producer), in display order. */
export const SOCIAL_EDITABLE_PLATFORMS: readonly SocialPlatform[] = SocialPlatformValues.filter(
  (platform) => platform !== 'LINKEDIN' || LINKEDIN_EDITABLE,
);

export const SOCIAL_LINKS_MAX = SOCIAL_EDITABLE_PLATFORMS.length;
export const SOCIAL_URL_MAX_LENGTH = 300;

// Host allowlist per platform (leading "www." is stripped before matching;
// subdomains of an allowed host also pass). WEBSITE accepts any https host.
export const SOCIAL_PLATFORM_HOSTS: Readonly<Record<SocialPlatform, readonly string[]>> = {
  INSTAGRAM: ['instagram.com'],
  TIKTOK: ['tiktok.com'],
  YOUTUBE: ['youtube.com', 'youtu.be'],
  FACEBOOK: ['facebook.com', 'fb.com'],
  X: ['x.com', 'twitter.com'],
  IMDB: ['imdb.com'],
  LINKEDIN: ['linkedin.com'],
  WEBSITE: [],
};

export const SocialLink = z.object({
  platform: z.enum(SocialPlatformValues),
  url: z
    .string()
    .trim()
    .url()
    .max(SOCIAL_URL_MAX_LENGTH)
    .startsWith('https://'),
});
export type SocialLink = z.infer<typeof SocialLink>;

function socialHostAllowed(platform: SocialPlatform, url: string): boolean {
  const allowed = SOCIAL_PLATFORM_HOSTS[platform];
  if (allowed.length === 0) return true; // WEBSITE: any https host
  let hostname: string;
  try {
    hostname = new URL(url).hostname.toLowerCase();
  } catch {
    return false;
  }
  const host = hostname.startsWith('www.') ? hostname.slice(4) : hostname;
  return allowed.some((h) => host === h || host.endsWith(`.${h}`));
}

export const SocialLinksInput = z
  .array(SocialLink)
  .max(SOCIAL_LINKS_MAX)
  .superRefine((links, ctx) => {
    const seen = new Set<SocialPlatform>();
    links.forEach((link, index) => {
      if (seen.has(link.platform)) {
        ctx.addIssue({
          code: 'custom',
          path: [index, 'platform'],
          message: `duplicate platform ${link.platform}`,
        });
      }
      seen.add(link.platform);
      if (!socialHostAllowed(link.platform, link.url)) {
        ctx.addIssue({
          code: 'custom',
          path: [index, 'url'],
          message: `url host is not valid for ${link.platform}`,
        });
      }
    });
  });
export type SocialLinksInput = z.infer<typeof SocialLinksInput>;

// =============================================================================
// Comp-card attributes (ON-SET Phase 4) — the complete-profile hub's ~22
// structured fields. Optional and NULLABLE: absent means "leave as is",
// explicit null means "erase this value" (the hub must be able to take
// back a sensitive answer — review finding). Enum values
// are stable wire identifiers (display strings live in i18n);
// fears / lookChanges store canonical Arabic chip values from
// shared/taxonomy/attributes.ts (same policy as skills).
// =============================================================================

const dedupe = <T>(values: readonly T[]): T[] => Array.from(new Set(values));

export const CompCardAttributeFields = {
  skinTone: z.enum(SkinToneValues).nullish(),
  clothingSize: z.enum(ClothingSizeValues).nullish(),
  shoeSizeEu: z.number().int().min(20).max(60).nullish(),
  hairColor: z.enum(HairColorValues).nullish(),
  hairTexture: z.enum(HairTextureValues).nullish(),
  hairLength: z.enum(HairLengthValues).nullish(),
  eyeColor: z.enum(EyeColorValues).nullish(),
  hasTattoo: z.boolean().nullish(),
  // Free text; only meaningful alongside hasTattoo = true (conditional
  // field in the hub — backend stores whatever pair the client sends).
  tattooLocation: z.string().trim().min(1).max(80).nullish(),
  eyewear: z.enum(EyewearValues).nullish(),
  hasBraces: z.boolean().nullish(),
  isUnionMember: z.boolean().nullish(),
  hasPassport: z.boolean().nullish(),
  // B3a: an old build's INTERNATIONAL is still taken (stored as sent).
  travelReadiness: z.enum(TravelReadinessInputValues).nullish(),
  fears: z
    .array(z.enum(FEAR_CHIPS))
    .max(FEAR_CHIPS.length)
    .transform(dedupe)
    .nullish(),
  lookChanges: z
    .array(z.enum(LOOK_CHANGE_CHIPS))
    .max(LOOK_CHANGE_CHIPS.length)
    .transform(dedupe)
    .nullish(),
  bloodType: z.enum(BloodTypeValues).nullish(),
  maritalStatus: z.enum(MaritalStatusValues).nullish(),
  educationLevel: z.enum(EducationLevelValues).nullish(),
  allergies: z.string().trim().min(1).max(200).nullish(),
  scars: z.string().trim().min(1).max(200).nullish(),
} as const;

// =============================================================================
// Talent profile phase (backend contract draft 1, B1) — playing age,
// training, recent brands, "not open to", chest / waist / hips and the work
// status. Every key is optional on write: absent leaves the stored value,
// null erases it (lists: [] clears; for recentBrands and notOpenTo, [] is
// the answer "none"). The cross-field rules (playing age in pairs, the
// recent-brands month window, busyUntil only with BUSY) run in
// checkTalentProfilePhaseFields, applied to the create and update inputs.
// =============================================================================

export const PLAYING_AGE_MIN = 13;
export const PLAYING_AGE_MAX = 99;
export const TRAINING_MAX = 10;
export const TRAINING_TEXT_MAX = 80;
export const TRAINING_YEAR_MIN = 1950;
export const TRAINING_YEAR_MAX = 2100;
export const RECENT_BRANDS_MAX = 10;
export const RECENT_BRAND_NAME_MAX = 60;
/** How far back a recent brand may go: this month and the 12 before it. */
export const RECENT_BRANDS_WINDOW_MONTHS = 12;
export const BODY_MEASUREMENT_MIN_CM = 40;
export const BODY_MEASUREMENT_MAX_CM = 200;
/** The furthest a BUSY status may reach, in days after today. */
export const BUSY_UNTIL_MAX_DAYS = 365;

/** `YYYY-MM`, a real month. */
export const YEAR_MONTH_PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/;

export const TrainingInput = z.object({
  title: z.string().trim().min(1).max(TRAINING_TEXT_MAX),
  place: z.string().trim().min(1).max(TRAINING_TEXT_MAX).optional(),
  year: z.number().int().min(TRAINING_YEAR_MIN).max(TRAINING_YEAR_MAX).optional(),
});
export type TrainingInput = z.infer<typeof TrainingInput>;

export const RecentBrandInput = z.object({
  category: z.enum(BrandCategoryValues),
  month: z.string().regex(YEAR_MONTH_PATTERN),
  brand: z.string().trim().min(1).max(RECENT_BRAND_NAME_MAX).optional(),
  // Producers see the brand name only when this is true (default false).
  showBrand: z.boolean().optional(),
});
export type RecentBrandInput = z.infer<typeof RecentBrandInput>;

const bodyMeasurementCm = z
  .number()
  .int()
  .min(BODY_MEASUREMENT_MIN_CM)
  .max(BODY_MEASUREMENT_MAX_CM)
  .nullish();

export const TalentProfilePhaseFields = {
  playingAgeMin: z.number().int().min(PLAYING_AGE_MIN).max(PLAYING_AGE_MAX).nullish(),
  playingAgeMax: z.number().int().min(PLAYING_AGE_MIN).max(PLAYING_AGE_MAX).nullish(),
  training: z.array(TrainingInput).max(TRAINING_MAX).optional(),
  recentBrands: z.array(RecentBrandInput).max(RECENT_BRANDS_MAX).optional(),
  // Deduped; the distinct chips are a closed set of six, so that is the
  // most a list can hold and there is no separate length cap.
  notOpenTo: z.array(z.enum(NOT_OPEN_TO_CHIPS)).transform(dedupe).optional(),
  chestCm: bodyMeasurementCm,
  waistCm: bodyMeasurementCm,
  hipsCm: bodyMeasurementCm,
  // B3a: OPEN, LIMITED or NOT_AVAILABLE (null stores OPEN); an old build's
  // BUSY and NOT_LOOKING are still taken.
  availabilityStatus: z.enum(AvailabilityStatusInputValues).nullish(),
  busyUntil: z.string().regex(CALENDAR_DAY_PATTERN).nullish(),
} as const;

// =============================================================================
// UX phase B3a (value lists) and B3b (measurements). Every key is optional:
// absent leaves the stored value, null erases it. The cross-field rules
// (availableFrom with its status, travelGovernorates with SELECTED_
// GOVERNORATES, genderIdentity agreeing with gender) run in
// checkTalentProfilePhaseFields too.
// =============================================================================

/** The furthest an `availableFrom` may be, in days after today (B3a). */
export const AVAILABLE_FROM_MAX_DAYS = 366;
export const INSEAM_CM_MIN = 30;
export const INSEAM_CM_MAX = 130;
export const SHOULDERS_CM_MIN = 20;
export const SHOULDERS_CM_MAX = 80;

export const TalentValueListFields = {
  genderIdentity: z.enum(GenderIdentityValues).optional(),
  availableFrom: z.string().regex(CALENDAR_DAY_PATTERN).nullish(),
  travelGovernorates: z.array(z.enum(EgyptGovernorates)).transform(dedupe).nullish(),
  build: z.enum(BodyBuildValues).nullish(),
  inseamCm: z.number().int().min(INSEAM_CM_MIN).max(INSEAM_CM_MAX).nullish(),
  shouldersCm: z.number().int().min(SHOULDERS_CM_MIN).max(SHOULDERS_CM_MAX).nullish(),
  topSize: z.enum(ClothingSizeValues).nullish(),
} as const;

// =============================================================================
// Design profile fields (UX phase B9) — the talent profile fields the new
// design shows that the API lacked. Optional on every write: absent leaves
// the stored value, null erases it (a list stores []). A list replaces the
// stored list and is deduplicated. On read, nationality goes to the owner
// and casting viewers (producers, admins) and is null for everyone else;
// every other field goes to every audience, like eyeColor.
// =============================================================================

/** A list of one value set: at most every value once. */
const valueList = <T extends readonly [string, ...string[]]>(values: T) =>
  z.array(z.enum(values)).max(values.length).transform(dedupe).nullish();

export const TalentDesignFields = {
  // ISO 3166-1 alpha-2 (shared COUNTRY_CODES), any case in, upper case out.
  nationality: z
    .string()
    .trim()
    .toUpperCase()
    .refine(isCountryCode, { message: 'must be an ISO 3166-1 alpha-2 code' })
    .nullish(),
  facialHair: z.enum(FacialHairValues).nullish(),
  remoteWork: z.boolean().nullish(),
  workSchedule: z.enum(WorkScheduleValues).nullish(),
  actingExperience: z.enum(ExperienceLevelValues).nullish(),
  commercialExperience: z.enum(ExperienceLevelValues).nullish(),
  modelingExperience: z.enum(ExperienceLevelValues).nullish(),
  specializations: valueList(TalentSpecializationValues),
  actingGenres: valueList(ActingGenreValues),
  rolePreferences: valueList(RolePreferenceValues),
  modelingPreferences: valueList(ModelingPreferenceValues),
  onCameraSpeaking: z.boolean().nullish(),
  preferredIndustries: valueList(IndustryValues),
  contentTypes: valueList(ContentTypeValues),
} as const;

const PLATFORM_DAY_FORMAT = new Intl.DateTimeFormat('en-US', {
  timeZone: PLATFORM_TIMEZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** Today on the platform (Cairo), `YYYY-MM-DD`. */
export function platformToday(now: Date = new Date()): string {
  const parts = PLATFORM_DAY_FORMAT.formatToParts(now);
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? '';
  return `${get('year')}-${get('month')}-${get('day')}`;
}

const shiftDay = shiftCalendarDay;

function isRealDay(day: string): boolean {
  return CALENDAR_DAY_PATTERN.test(day) && shiftDay(day, 0) === day;
}

/** Months from `from` to `to` (`YYYY-MM`); negative when `to` comes first. */
function monthsBetween(from: string, to: string): number {
  const [fy, fm] = from.split('-').map(Number);
  const [ty, tm] = to.split('-').map(Number);
  return (ty - fy) * 12 + (tm - fm);
}

/** A recent brand's month: not after this month, at most 12 months before it. */
export function isRecentBrandMonth(month: string, now: Date = new Date()): boolean {
  if (!YEAR_MONTH_PATTERN.test(month)) return false;
  const back = monthsBetween(month, platformToday(now).slice(0, 7));
  return back >= 0 && back <= RECENT_BRANDS_WINDOW_MONTHS;
}

/** The days a BUSY status may run until: today through today + 365. */
export function busyUntilWindow(now: Date = new Date()): { readonly min: string; readonly max: string } {
  const today = platformToday(now);
  return { min: today, max: shiftDay(today, BUSY_UNTIL_MAX_DAYS) };
}

export function isBusyUntilDay(day: string, now: Date = new Date()): boolean {
  if (!isRealDay(day)) return false;
  const { min, max } = busyUntilWindow(now);
  return day >= min && day <= max;
}

/** The days an `availableFrom` may be (B3a): tomorrow through today + 366. */
export function availableFromWindow(now: Date = new Date()): { readonly min: string; readonly max: string } {
  const today = platformToday(now);
  return { min: shiftDay(today, 1), max: shiftDay(today, AVAILABLE_FROM_MAX_DAYS) };
}

export function isAvailableFromDay(day: string, now: Date = new Date()): boolean {
  if (!isRealDay(day)) return false;
  const { min, max } = availableFromWindow(now);
  return day >= min && day <= max;
}

/**
 * How far ahead of the device clock the shared schema also accepts a day or
 * month. Mirrors the backend's "the shared schema is lenient by +3h" (delta
 * 1), applied here on top of the exact Cairo day/month: a value valid now or
 * three hours from now passes. Settled with the backend: the shared schema
 * keeps this +3h leniency, and the server re-checks the exact Cairo window
 * (day for busyUntil, 12-month window for recent brands) itself.
 */
export const PLATFORM_DAY_LENIENCY_MS = 3 * 60 * 60 * 1000;

/** True when `check` passes for now or for now + the leniency. */
function withLeniency(check: (now: Date) => boolean): boolean {
  const now = new Date();
  return check(now) || check(new Date(now.getTime() + PLATFORM_DAY_LENIENCY_MS));
}

type TalentProfilePhaseValues = {
  playingAgeMin?: number | null;
  playingAgeMax?: number | null;
  recentBrands?: readonly { month: string }[];
  availabilityStatus?: (typeof AvailabilityStatusInputValues)[number] | null;
  busyUntil?: string | null;
  availableFrom?: string | null;
  travelReadiness?: string | null;
  travelGovernorates?: readonly string[] | null;
  gender?: string;
  genderIdentity?: string;
};

/** The B1 rules one field alone cannot check. */
export function checkTalentProfilePhaseFields(
  data: TalentProfilePhaseValues,
  ctx: z.RefinementCtx,
): void {
  const { playingAgeMin: min, playingAgeMax: max } = data;
  if (min !== undefined || max !== undefined) {
    if (min === undefined || max === undefined || (min === null) !== (max === null)) {
      ctx.addIssue({
        code: 'custom',
        path: [min === undefined || min === null ? 'playingAgeMin' : 'playingAgeMax'],
        message: 'playingAgeMin and playingAgeMax are set together: both numbers or both null',
      });
    } else if (min !== null && max !== null && min > max) {
      ctx.addIssue({ code: 'custom', path: ['playingAgeMin'], message: 'playingAgeMin must be ≤ playingAgeMax' });
    }
  }
  data.recentBrands?.forEach((entry, index) => {
    if (
      YEAR_MONTH_PATTERN.test(entry.month) &&
      !withLeniency((now) => isRecentBrandMonth(entry.month, now))
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['recentBrands', index, 'month'],
        message: 'month must be this month or one of the 12 before it',
      });
    }
  });
  const { availabilityStatus: status, busyUntil } = data;
  if (status === undefined) {
    // Delta 1: any busyUntil key without a status is refused, null included.
    if (busyUntil !== undefined) {
      ctx.addIssue({ code: 'custom', path: ['busyUntil'], message: 'busyUntil needs availabilityStatus' });
    }
  } else if (status === 'BUSY') {
    if (typeof busyUntil !== 'string' || !withLeniency((now) => isBusyUntilDay(busyUntil, now))) {
      ctx.addIssue({
        code: 'custom',
        path: ['busyUntil'],
        message: `BUSY needs busyUntil between today and ${BUSY_UNTIL_MAX_DAYS} days from now`,
      });
    }
  } else if (typeof busyUntil === 'string') {
    ctx.addIssue({ code: 'custom', path: ['busyUntil'], message: `busyUntil is only allowed with BUSY` });
  }
  checkValueListFields(data, ctx);
}

/** The B3a rules one field alone cannot check. */
function checkValueListFields(data: TalentProfilePhaseValues, ctx: z.RefinementCtx): void {
  const { availabilityStatus: status, availableFrom } = data;
  if (availableFrom !== undefined && availableFrom !== null) {
    if (status !== 'LIMITED' && status !== 'NOT_AVAILABLE') {
      ctx.addIssue({
        code: 'custom',
        path: ['availableFrom'],
        message: 'availableFrom needs availabilityStatus LIMITED or NOT_AVAILABLE in the same body',
      });
    } else if (!withLeniency((now) => isAvailableFromDay(availableFrom, now))) {
      ctx.addIssue({
        code: 'custom',
        path: ['availableFrom'],
        message: `availableFrom must be after today and at most ${AVAILABLE_FROM_MAX_DAYS} days ahead`,
      });
    }
  }
  const { travelReadiness, travelGovernorates } = data;
  if (travelGovernorates !== undefined) {
    if (travelReadiness === undefined) {
      ctx.addIssue({ code: 'custom', path: ['travelGovernorates'], message: 'travelGovernorates needs travelReadiness' });
    } else if (travelReadiness === 'SELECTED_GOVERNORATES') {
      if (travelGovernorates === null || travelGovernorates.length === 0) {
        ctx.addIssue({
          code: 'custom',
          path: ['travelGovernorates'],
          message: 'SELECTED_GOVERNORATES needs at least one governorate',
        });
      }
    } else if (travelGovernorates !== null && travelGovernorates.length > 0) {
      ctx.addIssue({
        code: 'custom',
        path: ['travelGovernorates'],
        message: 'travelGovernorates only goes with SELECTED_GOVERNORATES',
      });
    }
  }
  const { gender, genderIdentity } = data;
  if (gender !== undefined && genderIdentity !== undefined) {
    const agrees =
      genderIdentity === gender ||
      (gender === 'OTHER' && (genderIdentity === 'NON_BINARY' || genderIdentity === 'PREFER_NOT_TO_SAY'));
    if (!agrees) {
      ctx.addIssue({ code: 'custom', path: ['genderIdentity'], message: 'genderIdentity must agree with gender' });
    }
  }
}

// Read side of the same fields (TalentPublicView). Optional, so an older
// server that does not send them still parses.

export const TrainingView = z.object({
  title: z.string(),
  place: z.string().nullable(),
  year: z.number().int().nullable(),
});
export type TrainingView = z.infer<typeof TrainingView>;

/**
 * Owner: every entry, with `showBrand`. Anyone else: the last 12 months, no
 * `showBrand`, `brand` null unless the talent chose to show it.
 */
export const RecentBrandView = z.object({
  category: z.enum(BrandCategoryValues),
  month: z.string(),
  brand: z.string().nullable(),
  showBrand: z.boolean().optional(),
});
export type RecentBrandView = z.infer<typeof RecentBrandView>;

/** B4: one tab's checklist on the owner's view. Item keys: READINESS_ITEMS. */
export const TabReadinessView = z.object({
  tab: z.enum(ProfileTabValues),
  ready: z.boolean(),
  done: z.number().int().min(0),
  total: z.number().int().min(0),
  // Keys as strings: a key this build does not know is skipped, not fatal.
  items: z.array(z.object({ key: z.string(), done: z.boolean() })),
});
export type TabReadinessView = z.infer<typeof TabReadinessView>;

/** B4: ready or not per tab, for ranking (producer view, search, saved rows). */
export const TabReadyMap = z.object({
  ACTING: z.boolean().optional(),
  COMMERCIAL: z.boolean().optional(),
  MODELING: z.boolean().optional(),
});
export type TabReadyMap = z.infer<typeof TabReadyMap>;

export const SectionsSavedAtView = z.object({
  lookChanges: z.string().optional(),
  recentBrands: z.string().optional(),
  notOpenTo: z.string().optional(),
});
export type SectionsSavedAtView = z.infer<typeof SectionsSavedAtView>;

// =============================================================================
// External work (ON-SET Phase 4) — self-added credits, disclaimered on the
// profile as "links you add yourself" vs the platform-verified Work
// history.
// =============================================================================

export const EXTERNAL_CREDITS_MAX = 10;

export const ExternalCreditInput = z.object({
  title: z.string().trim().min(2).max(120),
  url: z.string().trim().url().max(300).startsWith('https://').optional(),
  year: z.number().int().min(1950).max(2100).optional(),
  client: z.string().trim().min(1).max(80).optional(),
  note: z.string().trim().min(1).max(200).optional(),
  // Design profile fields (B9): the credit's format, a key of the live
  // project type list (GET /v1/taxonomy/project-types; 400
  // PROJECT_TYPE_INVALID for an unknown or archived one), and the billing.
  projectTypeKey: z.string().trim().min(1).max(80).optional(),
  billing: z.enum(CreditBillingValues).optional(),
});
export type ExternalCreditInput = z.infer<typeof ExternalCreditInput>;

export const ExternalCreditView = z.object({
  id: z.string(),
  title: z.string(),
  url: z.string().nullable(),
  year: z.number().int().nullable(),
  client: z.string().nullable(),
  note: z.string().nullable(),
  // Design profile fields (B9), optional on the wire: older servers send none.
  projectTypeKey: z.string().nullable().optional(),
  billing: z.enum(CreditBillingValues).nullable().optional(),
});
export type ExternalCreditView = z.infer<typeof ExternalCreditView>;

// Q1.9 (QA F-04): the marketplace is adult-only until kid accounts ship —
// a 12-year-old profile was accepted and then silently invisible. Enforced
// at the boundary, like a child's account type (Parent / guardian is not open).
export const TALENT_MIN_AGE_YEARS = 18;
export const TALENT_MAX_AGE_YEARS = 100;
export function isAdultDob(iso: string, now: Date = new Date()): boolean {
  const dob = new Date(iso);
  if (Number.isNaN(dob.getTime())) return false;
  const cutoff = new Date(now);
  cutoff.setUTCFullYear(cutoff.getUTCFullYear() - TALENT_MIN_AGE_YEARS);
  const oldest = new Date(now);
  oldest.setUTCFullYear(oldest.getUTCFullYear() - TALENT_MAX_AGE_YEARS);
  return dob <= cutoff && dob >= oldest;
}

/**
 * The talent profile's fields, unrefined (delta 1): use this for `.shape`,
 * `.pick`, `.extend` or `.partial`, since zod can't extend a refined schema.
 * Create and update below are refined schemas built from it.
 */
export const TalentProfileFields = z.object({
  displayName: z.string().trim().min(2).max(80),
  // Phase 3 funnel: stage name collected at signup, distinct from the
  // User.fullName legal name.
  stageName: SafeNameField(2, 80).optional(),
  dob: z
    .string()
    .datetime()
    .refine((iso) => isAdultDob(iso), {
      message: `Talent must be at least ${TALENT_MIN_AGE_YEARS} years old`,
    }),
  gender: z.enum(GenderValues),
  // Phase 3 wizard asks governorate only; city optional (stored as '').
  city: z.string().trim().min(1).optional(),
  // Q2.9: taxonomy key, localised client-side.
  governorate: z.enum(EgyptGovernorates),
  // Accepts legacy category values; always canonical after parse
  // (min/max bound the RAW input — normalization may dedupe). Round 4 set 3
  // (B1, §1.1) raised the raw cap from 6 to 12 for the nine types plus
  // MODEL; the UI cap is TALENT_CATEGORIES_MAX.
  categories: z
    .array(z.enum(TalentCategoryInputValues))
    .min(1)
    .max(12)
    .transform((values) => normalizeTalentCategories(values)),
  // null erases the stored value; a missing key keeps it.
  heightCm: z.number().int().min(100).max(230).nullish(),
  weightKg: z.number().int().min(30).max(200).nullish(),
  languages: z.array(z.string()).default([]),
  dialects: z.array(z.enum(DialectValues)).default([]),
  skills: z.array(z.string()).max(30).default([]),
  skillsDetailed: SkillsDetailedInput.optional(),
  openToTravel: z.boolean().default(false),
  // Nullable like the comp-card fields: a cleared bio must erase, not
  // round-trip as an empty string.
  bio: z.string().max(500).nullish(),
  socialLinks: SocialLinksInput.optional(),
  // Phase 4 comp-card attributes (complete-profile hub). Writing
  // travelReadiness also derives openToTravel server-side.
  ...CompCardAttributeFields,
  // Talent profile phase (B1).
  ...TalentProfilePhaseFields,
  // UX phase B3a / B3b.
  ...TalentValueListFields,
  // UX phase B9 (design profile fields).
  ...TalentDesignFields,
});
export const CreateTalentProfileInput = TalentProfileFields.superRefine(
  checkTalentProfilePhaseFields,
);
export type CreateTalentProfileInput = z.infer<typeof CreateTalentProfileInput>;

// `.partial()` alone is NOT safe here: zod v4 keeps a field's `.default()`
// through `.partial()`, so parsing `{bio}` on the mobile side emitted
// `{bio, skills: [], languages: [], dialects: [], openToTravel: false}` and
// a PATCH that touched one field silently WIPED the others (the backend
// applies every present key). zod v3 does not do this, so the backend
// contract looked fine in isolation. Re-declaring the four defaulted
// fields as plain optionals makes absence mean absence in both majors.
export const UpdateTalentProfileInput = TalentProfileFields.partial()
  .extend({
  // Q1.9 (QA F-08): date of birth is set once. A PATCH that carried it used
  // to answer 200 and drop the field, so the client believed the edit saved.
  // zod 4 treats a bare z.undefined() field as REQUIRED (the backend's zod 3
  // does not), which would force every PATCH to carry `dob: undefined`.
  // `.optional()` keeps the behaviour the contract intends: absent is fine,
  // present-and-undefined is fine, any actual value is refused.
  dob: z.undefined({ error: 'dob is immutable' }).optional(),
  languages: z.array(z.string()).optional(),
  dialects: z.array(z.enum(DialectValues)).optional(),
  skills: z.array(z.string()).max(30).optional(),
  openToTravel: z.boolean().optional(),
  })
  .superRefine(checkTalentProfilePhaseFields);
export type UpdateTalentProfileInput = z.infer<typeof UpdateTalentProfileInput>;

export const UpdateTalentPrivacyInput = z.object({
  // B3a: PUBLIC, VERIFIED_PRODUCERS or HIDDEN; APPLICATIONS_ONLY for a server
  // before B3a (src/shared/enums/value-mapping.ts).
  visibility: z.enum(ProfileVisibilityInputValues).optional(),
  hideAge: z.boolean().optional(),
  locationPrecision: z.enum(LocationPrecisionValues).optional(),
});
export type UpdateTalentPrivacyInput = z.infer<typeof UpdateTalentPrivacyInput>;

// =============================================================================
// BlockedProducerList — N-07 Blocked accounts (GET /v1/talents/me/blocks).
// Mirror of ecc-backend src/shared/dto/talent.ts. The talent's own blocks,
// newest first, capped at BLOCKED_PRODUCERS_LIST_MAX; no contact details.
// =============================================================================

/**
 * Most producers one talent can block; past it the server answers 409
 * TALENT_BLOCK_LIMIT, so every block in force fits the list.
 */
export const BLOCKED_PRODUCERS_MAX = 200;

/** The block list returns every block, so its cap is the blocking cap. */
export const BLOCKED_PRODUCERS_LIST_MAX = BLOCKED_PRODUCERS_MAX;

export const BlockedProducerView = z.object({
  producerId: z.string(),
  companyName: z.string(),
  companyType: z.string(),
  logoUrl: z.string().nullable(),
  verified: z.boolean(),
});
export type BlockedProducerView = z.infer<typeof BlockedProducerView>;

export const BlockedProducerList = z.object({
  items: z.array(BlockedProducerView).max(BLOCKED_PRODUCERS_LIST_MAX),
});
export type BlockedProducerList = z.infer<typeof BlockedProducerList>;

/** Most skills one search may require. */
export const TALENT_SEARCH_SKILLS_MAX = 10;
/** The height filter's bounds, whole cm. */
export const TALENT_SEARCH_HEIGHT_MIN_CM = 100;
export const TALENT_SEARCH_HEIGHT_MAX_CM = 230;
/** The live count's ceiling: shown as "99+". */
export const TALENT_COUNT_CAP = 100;
/** Most "drop this filter" suggestions a zero count carries. */
export const TALENT_COUNT_SUGGESTIONS_MAX = 3;
/** Most values any other repeatable key may carry. */
export const TALENT_SEARCH_LIST_MAX = 30;

/** One value, or (a repeatable key, sent several times) a list: any of them. */
const oneOrMany = <T extends z.ZodTypeAny>(item: T) =>
  z.union([item, z.array(item).min(1).max(TALENT_SEARCH_LIST_MAX)]);

/**
 * Search plan seam (request, GET /v1/talents and GET /v1/talents/count):
 * keys today's server does not take. Every one optional; the app sends them
 * only once TalentSearchCaps (src/lib/search-seams.ts) says the server does.
 * `governorate`, `category`, `build` and `hairColor` stay as today and also
 * become repeatable (any of them); see TalentSearchQuery.
 */
export const TalentSearchSeamFields = {
  /** Stored skill values; a talent must have all. */
  skills: z.array(z.string().min(1)).max(TALENT_SEARCH_SKILLS_MAX).optional(),
  /** The nine English language names; all. */
  languages: z.array(z.enum(TalentSearchLanguageValues)).max(TalentSearchLanguageValues.length).optional(),
  /** All. */
  dialects: z.array(z.enum(DialectValues)).max(TALENT_SEARCH_LIST_MAX).optional(),
  /** Whole cm, inclusive. */
  heightMin: z.coerce.number().int().min(TALENT_SEARCH_HEIGHT_MIN_CM).max(TALENT_SEARCH_HEIGHT_MAX_CM).optional(),
  heightMax: z.coerce.number().int().min(TALENT_SEARCH_HEIGHT_MIN_CM).max(TALENT_SEARCH_HEIGHT_MAX_CM).optional(),
  /** "Free on my dates": the first shoot day, YYYY-MM-DD, today or later in Cairo (platform day). */
  freeFrom: z.string().regex(CALENDAR_DAY_PATTERN).optional(),
  /** `true` only. */
  hasReel: z.literal(true).optional(),
  sort: z.enum(TalentSearchSortValues).optional(),
  /** `true` only: "Might also fit" rows after the exact matches, one cursor across both. */
  includeMaybe: z.literal(true).optional(),
} as const;

/** One "drop this filter" suggestion of a zero count. */
export const TalentCountSuggestion = z.object({
  filter: z.enum(TalentCountFilterValues),
  /** Set for skills, languages and dialects: the one value. Absent: the whole filter. */
  value: z.string().optional(),
  /** Exact matches without it. */
  count: z.number().int().min(1).max(TALENT_COUNT_CAP),
});
export type TalentCountSuggestion = z.infer<typeof TalentCountSuggestion>;

/**
 * GET /v1/talents/count: each count capped at TALENT_COUNT_CAP (100, shown
 * "99+"). `without` only with `suggest=true` and both counts 0, biggest
 * first. An older server has no such route and answers 404.
 */
export const TalentCountResult = z.object({
  exact: z.number().int().min(0).max(TALENT_COUNT_CAP),
  maybe: z.number().int().min(0).max(TALENT_COUNT_CAP),
  without: z.array(TalentCountSuggestion).max(TALENT_COUNT_SUGGESTIONS_MAX).optional(),
});
export type TalentCountResult = z.infer<typeof TalentCountResult>;

// Producer-side talent search query + paginated result. Filters mirror the
// backend; row shape is intentionally smaller than TalentPublicView (drops
// bio / skills / the gallery) to keep list rendering cheap.
/** Longest name query the talent search accepts (matches the API). */
export const TALENT_SEARCH_QUERY_MAX = 60;

export const TalentSearchQuery = z
  .object({
    // Search plan seam: repeatable (any of them) once the server takes it.
    category: oneOrMany(TalentCategoryField).optional(),
    // B3a: any stored value. OTHER finds everyone the gender key shows as
    // OTHER; a new value finds the talents whose genderIdentity reads it.
    gender: z.enum(StoredGenderValues).optional(),
    governorate: oneOrMany(z.enum(EgyptGovernorates)).optional(),
    ageMin: z.coerce.number().int().min(13).max(99).optional(),
    ageMax: z.coerce.number().int().min(13).max(99).optional(),
    openToTravel: z.coerce.boolean().optional(),
    // Name search (display or stage name, any case). Blank = absent.
    q: z
      .string()
      .trim()
      .max(TALENT_SEARCH_QUERY_MAX)
      .optional()
      .transform((v) => (v ? v : undefined)),
    // B3a: look and level filters (exact look match; a level matches a pick
    // on that scale ranked the rung or higher).
    ...TalentSearchCriteriaFields,
    // Search plan seam: fields the server does not take yet. The app sends
    // them only once TALENT_SEARCH_CAPS (src/lib/talent-search-filters.ts)
    // says the server filters by them; until then they are never sent.
    ...TalentSearchSeamFields,
    build: oneOrMany(z.enum(BodyBuildValues)).optional(),
    hairColor: oneOrMany(z.enum(HairColorValues)).optional(),
    cursor: z.string().optional(),
    limit: z.coerce.number().int().min(1).max(50).default(20),
  })
  .refine(
    (q) => q.ageMin === undefined || q.ageMax === undefined || q.ageMin <= q.ageMax,
    { message: 'ageMin must be ≤ ageMax', path: ['ageMin'] },
  );
export type TalentSearchQuery = z.infer<typeof TalentSearchQuery>;

export const TalentSearchRow = z.object({
  id: z.string(),
  displayName: z.string(),
  primaryPhotoUrl: z.string().url().nullable(),
  categories: z.array(z.enum(TalentCategoryValues)),
  ageBucket: z.string().nullable(),
  governorate: z.string(),
  city: z.string().nullable(),
  heightCm: z.number().int().nullable(),
  lastActiveBucket: z.enum(['today', 'this_week', 'this_month', 'older']),
  verified: z.boolean(),
  // Cached reputation. Null avg until the first rating lands (count 0)
  // so clients can hide the stars instead of showing a fake 0.0.
  ratingAvg: z.number().nullable(),
  ratingCount: z.number().int(),
  // Round 4 E2: the talent's active showreel when the viewer may see it,
  // else null. durationSec is whole seconds, null when unknown; parsed as
  // any number (the card rounds it and drops a non-positive one) so a
  // stray value never fails the whole page. Optional: servers before this
  // change don't send the key.
  reel: z.object({ durationSec: z.number().nullable() }).nullable().optional(),
  // Talent profile phase (B4): ready per tab, the talent's tabs only.
  // Optional: older servers don't send it.
  tabReady: TabReadyMap.optional(),
  // B7: a guardian-managed child's profile (switch on). Never the guardian's
  // name on this side. Optional: absent everywhere else.
  guardianManaged: z.boolean().optional(),
  // Search plan seam: present only on a "Might also fit" row (includeMaybe),
  // saying which filters it misses. Read as strings: a value this build does
  // not know is dropped, not a failed row.
  missing: z.array(z.string()).optional(),
});
export type TalentSearchRow = z.infer<typeof TalentSearchRow>;

export const TalentSearchResult = z.object({
  items: z.array(z.lazy(() => TalentSearchRow)),
  nextCursor: z.string().nullable(),
});
export type TalentSearchResult = {
  items: TalentSearchRow[];
  nextCursor: string | null;
};

// =============================================================================
// Saved talent (talent profile phase, B5) — a producer's bookmarks.
//   POST   /v1/talents/:id/save          → SaveTalentResult {saved: true, savedAt}
//   DELETE /v1/talents/:id/save          → SaveTalentResult {saved: false}
//   GET    /v1/producers/me/saved-talent → SavedTalentResult, newest first
// =============================================================================

/** Most talent one producer can save; past it, 409 SAVED_TALENT_LIMIT. */
export const SAVED_TALENT_MAX = 500;
export const SAVED_TALENT_PAGE_MAX = 50;
export const SAVED_TALENT_PAGE_DEFAULT = 20;

export const SaveTalentResult = z.object({
  saved: z.boolean(),
  savedAt: z.string().optional(),
});
export type SaveTalentResult = z.infer<typeof SaveTalentResult>;

export const SavedTalentQuery = z.object({
  cursor: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(SAVED_TALENT_PAGE_MAX).default(SAVED_TALENT_PAGE_DEFAULT),
});
export type SavedTalentQuery = z.infer<typeof SavedTalentQuery>;

/** A search row plus when the producer saved it. */
export const SavedTalentRow = TalentSearchRow.extend({
  savedAt: z.string(),
});
export type SavedTalentRow = z.infer<typeof SavedTalentRow>;

export const SavedTalentResult = z.object({
  items: z.array(SavedTalentRow),
  nextCursor: z.string().nullable(),
});
export type SavedTalentResult = z.infer<typeof SavedTalentResult>;

export const TalentPublicView = z.object({
  id: z.string(),
  displayName: z.string(),
  stageName: z.string().nullable(),
  // Public share slug (onset.app/p/{slug}); null only for rows created
  // before the Phase 4 backfill ran.
  slug: z.string().nullable(),
  bio: z.string().nullable(),
  categories: z.array(z.enum(TalentCategoryValues)),
  skills: z.array(z.string()),
  // Structured picks [{skill, level?}] — canonical Arabic values.
  skillsDetailed: z.array(SkillPick),
  languages: z.array(z.string()),
  dialects: z.array(z.enum(DialectValues)),
  heightCm: z.number().int().nullable(),
  governorate: z.string(),
  city: z.string().nullable(),
  age: z.number().int().nullable(),
  ageBucket: z.string().nullable(),
  primaryPhotoUrl: z.string().url().nullable(),
  verified: z.boolean(),
  // ON-SET Phase 6 — government-ID verification, and the filled trust slots
  // out of TRUST_LADDER_MAX. Computed server-side so every trust surface
  // agrees about the same talent.
  idVerifiedAt: z.string().nullable(),
  verifiedCount: z.number().int().min(0).max(TRUST_LADDER_MAX),
  completeness: z.number().int().min(0).max(100),
  lastActiveBucket: z.enum(['today', 'this_week', 'this_month', 'older']),
  openToTravel: z.boolean(),
  // Cached reputation (see TalentSearchRow note on null semantics).
  ratingAvg: z.number().nullable(),
  ratingCount: z.number().int(),
  // Share of ratings scoring ≥4, 0–100. Null until ratingCount reaches
  // RATING_RECOMMEND_MIN_COUNT.
  recommendPct: z.number().int().nullable(),
  // Ordered public gallery (IMAGE + VIDEO). Sorted by talent-controlled
  // position. Only present on single-profile reads — search rows never
  // carry it.
  media: z.array(MediaAssetView),
  // Ordered external profiles rendered as an icon row.
  socialLinks: z.array(SocialLink),
  // Self-added external credits (disclaimered section, newest first).
  externalCredits: z.array(ExternalCreditView),
  // Completeness v2: stable keys (shared/constants/completeness.ts) for
  // whatever the profile is still missing, ordered by weight desc.
  // Unknown keys must be tolerated (forward-compat).
  missingItems: z.array(z.string()),
  // Phase 4 comp-card attributes — self-declared, public by product
  // decision (mirrors the prototype's public comp-card + spec grid).
  weightKg: z.number().int().nullable(),
  skinTone: z.enum(SkinToneValues).nullable(),
  clothingSize: z.enum(ClothingSizeValues).nullable(),
  shoeSizeEu: z.number().int().nullable(),
  hairColor: z.enum(HairColorValues).nullable(),
  hairTexture: z.enum(HairTextureValues).nullable(),
  hairLength: z.enum(HairLengthValues).nullable(),
  eyeColor: z.enum(EyeColorValues).nullable(),
  hasTattoo: z.boolean().nullable(),
  tattooLocation: z.string().nullable(),
  eyewear: z.enum(EyewearValues).nullable(),
  hasBraces: z.boolean().nullable(),
  isUnionMember: z.boolean().nullable(),
  hasPassport: z.boolean().nullable(),
  // B3a: the stored value, old values included (read it through
  // coerceTravelReadiness).
  travelReadiness: z.enum(TravelReadinessInputValues).nullable(),
  fears: z.array(z.string()),
  lookChanges: z.array(z.string()),
  // B2: owner-only. Every other audience gets the keys left out (older
  // servers sent them as null), so they are optional.
  bloodType: z.enum(BloodTypeValues).nullable().optional(),
  maritalStatus: z.enum(MaritalStatusValues).nullable().optional(),
  educationLevel: z.enum(EducationLevelValues).nullable().optional(),
  allergies: z.string().nullable().optional(),
  scars: z.string().nullable(),
  // Owner-only (GET/PATCH /talents/me). Optional so a server that does not
  // send them yet degrades to "unknown", never to a parse failure:
  //   gender            — the apply sheet's gender-mismatch warning and the
  //                       post-onboarding edit form read it;
  //   blockedProducerIds — producer profile ids this talent blocked, so the
  //                       Block/Unblock action shows the right state.
  gender: z.enum(GenderValues).nullable().optional(),
  // B3a, every audience: the finer answer (a stored OTHER reads
  // PREFER_NOT_TO_SAY). Read it through viewGenderIdentity.
  genderIdentity: z.enum(GenderIdentityValues).optional(),
  blockedProducerIds: z.array(z.string()).optional(),
  // Owner-only (P-10 Share & visibility): who can see the profile. Nullish so
  // a server that does not send it yet reads as "unknown", not a parse error.
  // B3a: the stored value (APPLICATIONS_ONLY included); read it through
  // coerceProfileVisibility.
  visibility: z.enum(ProfileVisibilityInputValues).nullish(),
  // Owner-only (P-10): the stored privacy switches. `hideAge` is the talent's
  // choice; `ageAlwaysHidden` = a minor, whose age is hidden whatever it says.
  // Nullish: an older server does not send them and the switches stay out.
  hideAge: z.boolean().nullish(),
  ageAlwaysHidden: z.boolean().nullish(),
  locationPrecision: z.enum(LocationPrecisionValues).nullish(),
  // Talent referral program (docs/referral/CONTRACT.md §6): three verified
  // invitees earn the Founding Talent badge. Own and public views; optional
  // so a server that does not send it yet reads as "no badge".
  foundingTalent: z.boolean().optional(),
  // Owner-only (round 4 set 3, §1.3): one-time prompts still waiting for an
  // answer. Optional: a pre-set-3 server does not send the key, and its
  // absence is how the app knows it talks to one (§1.4).
  pendingPrompts: z.array(z.enum(TalentPromptValues)).optional(),
  // ---------------------------------------------------------------------------
  // Talent profile phase (contract draft 1). All optional: a server before
  // the phase sends none of them. Once it does, the defaults are null for
  // numbers, [] for lists and OPEN for the status.
  // ---------------------------------------------------------------------------
  // B1, every audience.
  playingAgeMin: z.number().int().nullable().optional(),
  playingAgeMax: z.number().int().nullable().optional(),
  training: z.array(TrainingView).optional(),
  notOpenTo: z.array(z.string()).optional(),
  // B1: owner every entry (with showBrand); others the last 12 months with
  // brand null unless shown.
  recentBrands: z.array(RecentBrandView).optional(),
  // B1: owner, verified producers and admins; null for everyone else.
  chestCm: z.number().int().nullable().optional(),
  waistCm: z.number().int().nullable().optional(),
  hipsCm: z.number().int().nullable().optional(),
  // B1: the effective status (a BUSY past busyUntil reads OPEN); busyUntil
  // (`YYYY-MM-DD`) only while BUSY. B3a servers send the new list with
  // `availableFrom`; read both through effectiveAvailability.
  availabilityStatus: z.enum(AvailabilityStatusInputValues).optional(),
  busyUntil: z.string().nullable().optional(),
  // ---------------------------------------------------------------------------
  // UX phase B3a / B3b. All optional: a server before them sends none.
  // ---------------------------------------------------------------------------
  // B3a, every audience that gets travelReadiness. A B3a server always sends
  // travelGovernorates ([] by default): that is how the app knows it.
  availableFrom: z.string().nullable().optional(),
  travelGovernorates: z.array(z.string()).optional(),
  build: z.enum(BodyBuildValues).nullable().optional(),
  // B3b: inseam and shoulders keep the chest / waist / hips rule (owner,
  // admins, verified producers); topSize follows clothingSize (every
  // audience that reads the profile gets the stored value).
  inseamCm: z.number().int().nullable().optional(),
  shouldersCm: z.number().int().nullable().optional(),
  topSize: z.enum(ClothingSizeValues).nullable().optional(),
  // B3b: the one voice sample (AUDIO), withheld with the profile.
  voiceSample: MediaAssetView.nullable().optional(),
  // B9 (design profile fields), optional on the wire: a server before B9
  // sends none. nationality: the owner and casting viewers only (null for
  // everyone else); the rest go to every audience.
  nationality: z.string().nullable().optional(),
  facialHair: z.enum(FacialHairValues).nullable().optional(),
  remoteWork: z.boolean().nullable().optional(),
  workSchedule: z.enum(WorkScheduleValues).nullable().optional(),
  actingExperience: z.enum(ExperienceLevelValues).nullable().optional(),
  commercialExperience: z.enum(ExperienceLevelValues).nullable().optional(),
  modelingExperience: z.enum(ExperienceLevelValues).nullable().optional(),
  specializations: z.array(z.enum(TalentSpecializationValues)).optional(),
  actingGenres: z.array(z.enum(ActingGenreValues)).optional(),
  rolePreferences: z.array(z.enum(RolePreferenceValues)).optional(),
  modelingPreferences: z.array(z.enum(ModelingPreferenceValues)).optional(),
  onCameraSpeaking: z.boolean().nullable().optional(),
  preferredIndustries: z.array(z.enum(IndustryValues)).optional(),
  contentTypes: z.array(z.enum(ContentTypeValues)).optional(),
  // B4, owner view: the checklist of each of the talent's tabs, in tab
  // order, and when each "answer none" section was last saved.
  readiness: z.array(TabReadinessView).optional(),
  sectionsSavedAt: SectionsSavedAtView.optional(),
  // B4, producer view: ready per tab (ranking only).
  tabReady: TabReadyMap.optional(),
  // B5, producer viewers only: whether this producer saved the talent.
  saved: z.boolean().optional(),
  // Producer and admin reads only: true exactly when the anonymous read
  // (the share link) would open the profile now. It never says why not.
  // Absent for the owner, other talents and anonymous readers: absent means
  // not shareable. Read live, so a re-read follows the talent's settings.
  shareable: z.boolean().optional(),
  // B7, guardian-managed profiles (switch on). Every audience gets
  // `guardianManaged`; only the owner (the guardian) gets the guardian's
  // name and the consent status. Optional: older servers send none.
  guardianManaged: z.boolean().optional(),
  guardianName: z.string().nullable().optional(),
  guardianConsentStatus: z.enum(GuardianConsentStatusValues).optional(),
});
export type TalentPublicView = z.infer<typeof TalentPublicView>;
