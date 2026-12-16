import { z } from 'zod';
import { TRUST_LADDER_MAX } from '../constants/trust';
import {
  BloodTypeValues,
  ClothingSizeValues,
  DialectValues,
  EducationLevelValues,
  EyeColorValues,
  EyewearValues,
  GenderValues,
  HairColorValues,
  HairLengthValues,
  HairTextureValues,
  LocationPrecisionValues,
  MaritalStatusValues,
  ProfileVisibilityValues,
  SkinToneValues,
  SocialPlatformValues,
  normalizeTalentCategories,
  TalentCategoryInputValues,
  TalentCategoryValues,
  TalentPromptValues,
  TravelReadinessValues,
  type SocialPlatform,
} from '../enums';

import { EgyptGovernorates } from '../taxonomy/egypt';
import { FEAR_CHIPS, LOOK_CHANGE_CHIPS } from '../taxonomy/attributes';
import { TalentCategoryField } from './category';
import { MediaAssetView } from './media';
import { SafeNameField } from './name';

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
  travelReadiness: z.enum(TravelReadinessValues).nullish(),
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
});
export type ExternalCreditInput = z.infer<typeof ExternalCreditInput>;

export const ExternalCreditView = z.object({
  id: z.string(),
  title: z.string(),
  url: z.string().nullable(),
  year: z.number().int().nullable(),
  client: z.string().nullable(),
  note: z.string().nullable(),
});
export type ExternalCreditView = z.infer<typeof ExternalCreditView>;

// Q1.9 (QA F-04): the marketplace is adult-only until kid accounts ship —
// a 12-year-old profile was accepted and then silently invisible. Enforced
// at the boundary, like KID_TALENT is refused in SetRoleInput.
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

export const CreateTalentProfileInput = z.object({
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
  heightCm: z.number().int().min(100).max(230).optional(),
  weightKg: z.number().int().min(30).max(200).optional(),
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
});
export type CreateTalentProfileInput = z.infer<typeof CreateTalentProfileInput>;

// `.partial()` alone is NOT safe here: zod v4 keeps a field's `.default()`
// through `.partial()`, so parsing `{bio}` on the mobile side emitted
// `{bio, skills: [], languages: [], dialects: [], openToTravel: false}` and
// a PATCH that touched one field silently WIPED the others (the backend
// applies every present key). zod v3 does not do this, so the backend
// contract looked fine in isolation. Re-declaring the four defaulted
// fields as plain optionals makes absence mean absence in both majors.
export const UpdateTalentProfileInput = CreateTalentProfileInput.partial().extend({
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
});
export type UpdateTalentProfileInput = z.infer<typeof UpdateTalentProfileInput>;

export const UpdateTalentPrivacyInput = z.object({
  visibility: z.enum(ProfileVisibilityValues).optional(),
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

// Producer-side talent search query + paginated result. Filters mirror the
// backend; row shape is intentionally smaller than TalentPublicView (drops
// bio / skills / the gallery) to keep list rendering cheap.
/** Longest name query the talent search accepts (matches the API). */
export const TALENT_SEARCH_QUERY_MAX = 60;

export const TalentSearchQuery = z
  .object({
    category: TalentCategoryField.optional(),
    gender: z.enum(GenderValues).optional(),
    governorate: z.enum(EgyptGovernorates).optional(),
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
  // out of TRUST_LADDER_MAX. Computed server-side so this badge and a
  // self-tape slate can never disagree about the same talent.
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
  travelReadiness: z.enum(TravelReadinessValues).nullable(),
  fears: z.array(z.string()),
  lookChanges: z.array(z.string()),
  bloodType: z.enum(BloodTypeValues).nullable(),
  maritalStatus: z.enum(MaritalStatusValues).nullable(),
  educationLevel: z.enum(EducationLevelValues).nullable(),
  allergies: z.string().nullable(),
  scars: z.string().nullable(),
  // Owner-only (GET/PATCH /talents/me). Optional so a server that does not
  // send them yet degrades to "unknown", never to a parse failure:
  //   gender            — the apply sheet's gender-mismatch warning and the
  //                       post-onboarding edit form read it;
  //   blockedProducerIds — producer profile ids this talent blocked, so the
  //                       Block/Unblock action shows the right state.
  gender: z.enum(GenderValues).nullable().optional(),
  blockedProducerIds: z.array(z.string()).optional(),
  // Owner-only (P-10 Share & visibility): who can see the profile. Nullish so
  // a server that does not send it yet reads as "unknown", not a parse error.
  visibility: z.enum(ProfileVisibilityValues).nullish(),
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
});
export type TalentPublicView = z.infer<typeof TalentPublicView>;
