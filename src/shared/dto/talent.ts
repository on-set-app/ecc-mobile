import { z } from 'zod';
import {
  DialectValues,
  GenderValues,
  LocationPrecisionValues,
  ProfileVisibilityValues,
  SocialPlatformValues,
  normalizeTalentCategories,
  TalentCategoryInputValues,
  TalentCategoryValues,
  type SocialPlatform,
} from '../enums';

import { TalentCategoryField } from './category';
import { MediaAssetView } from './media';

// =============================================================================
// Social links — talent-managed row of external profiles, shown as an icon
// row on the public profile. Stored as an ordered jsonb array; PATCH
// semantics are full-array replace (same as skills/languages).
// =============================================================================

export const SOCIAL_LINKS_MAX = SocialPlatformValues.length;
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

export const CreateTalentProfileInput = z.object({
  displayName: z.string().trim().min(2).max(80),
  dob: z.string().datetime(),
  gender: z.enum(GenderValues),
  city: z.string().trim().min(1),
  governorate: z.string().trim().min(1),
  // Accepts legacy category values; always canonical after parse
  // (min/max bound the RAW input — normalization may dedupe).
  categories: z
    .array(z.enum(TalentCategoryInputValues))
    .min(1)
    .max(4)
    .transform((values) => normalizeTalentCategories(values)),
  heightCm: z.number().int().min(100).max(230).optional(),
  languages: z.array(z.string()).default([]),
  dialects: z.array(z.enum(DialectValues)).default([]),
  skills: z.array(z.string()).max(30).default([]),
  openToTravel: z.boolean().default(false),
  bio: z.string().max(500).optional(),
  socialLinks: SocialLinksInput.optional(),
});
export type CreateTalentProfileInput = z.infer<typeof CreateTalentProfileInput>;

export const UpdateTalentProfileInput = CreateTalentProfileInput.partial();
export type UpdateTalentProfileInput = z.infer<typeof UpdateTalentProfileInput>;

export const UpdateTalentPrivacyInput = z.object({
  visibility: z.enum(ProfileVisibilityValues).optional(),
  hideAge: z.boolean().optional(),
  locationPrecision: z.enum(LocationPrecisionValues).optional(),
});
export type UpdateTalentPrivacyInput = z.infer<typeof UpdateTalentPrivacyInput>;

export const VoiceSample = z.object({
  dialect: z.enum(DialectValues),
  url: z.string().url(),
  durationMs: z.number().int().nullable(),
});
export type VoiceSample = z.infer<typeof VoiceSample>;

// Producer-side talent search query + paginated result. Filters mirror the
// backend; row shape is intentionally smaller than TalentPublicView (drops
// bio / skills / voiceSamples) to keep list rendering cheap.
export const TalentSearchQuery = z
  .object({
    category: TalentCategoryField.optional(),
    gender: z.enum(GenderValues).optional(),
    governorate: z.string().trim().min(1).max(80).optional(),
    ageMin: z.coerce.number().int().min(13).max(99).optional(),
    ageMax: z.coerce.number().int().min(13).max(99).optional(),
    openToTravel: z.coerce.boolean().optional(),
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
  bio: z.string().nullable(),
  categories: z.array(z.enum(TalentCategoryValues)),
  skills: z.array(z.string()),
  languages: z.array(z.string()),
  dialects: z.array(z.enum(DialectValues)),
  voiceSamples: z.array(VoiceSample),
  heightCm: z.number().int().nullable(),
  governorate: z.string(),
  city: z.string().nullable(),
  age: z.number().int().nullable(),
  ageBucket: z.string().nullable(),
  primaryPhotoUrl: z.string().url().nullable(),
  verified: z.boolean(),
  completeness: z.number().int().min(0).max(100),
  lastActiveBucket: z.enum(['today', 'this_week', 'this_month', 'older']),
  openToTravel: z.boolean(),
  // Cached reputation (see TalentSearchRow note on null semantics).
  ratingAvg: z.number().nullable(),
  ratingCount: z.number().int(),
  // Ordered public gallery (IMAGE + VIDEO only; AUDIO surfaces as
  // voiceSamples). Sorted by talent-controlled position. Only present on
  // single-profile reads — search rows never carry it.
  media: z.array(MediaAssetView),
  // Ordered external profiles rendered as an icon row.
  socialLinks: z.array(SocialLink),
});
export type TalentPublicView = z.infer<typeof TalentPublicView>;
