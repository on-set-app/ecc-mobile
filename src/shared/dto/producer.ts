import { z } from 'zod';
import {
  ProducerAccountGroupValues,
  ProducerCompanyTypeValues,
  ProducerEntityTypeValues,
  SocialPlatformValues,
} from '../enums';
import { MEDIA_ALLOWED_IMAGE_TYPES, MEDIA_MAX_IMAGE_BYTES } from './media';
import { SOCIAL_EDITABLE_PLATFORMS, SocialLink, SocialLinksInput } from './talent';
import { COUNTRY_CODES } from '../taxonomy/countries';
import { EgyptGovernorates } from '../taxonomy/egypt';
import { PRODUCER_ACCOUNT_TYPE_KEY_MAX_LENGTH } from '../taxonomy/producer-account-types';

/**
 * ON-SET Phase 9 — company logo. Same key discipline as the project cover:
 * the presign mints the key, the client hands the KEY back, and the server
 * is the only thing that turns a key into a stored URL.
 */
export const CreateProducerLogoUrlInput = z.object({
  contentType: z.enum(MEDIA_ALLOWED_IMAGE_TYPES),
  sizeBytes: z.number().int().positive().max(MEDIA_MAX_IMAGE_BYTES),
});
export type CreateProducerLogoUrlInput = z.infer<typeof CreateProducerLogoUrlInput>;

export const ProducerLogoUrlView = z.object({
  key: z.string(),
  uploadUrl: z.string().url(),
  // zod v4 needs both key and value types; the backend's v3 mirror writes
  // z.record(z.string()). Shape parity, not byte parity.
  headers: z.record(z.string(), z.string()),
  expiresAt: z.string().datetime(),
});
export type ProducerLogoUrlView = z.infer<typeof ProducerLogoUrlView>;

export const PRODUCER_FOUNDED_YEAR_MIN = 1900;

// Bounded at parse time, not at module load — a max frozen at boot starts
// rejecting the current year on the first of January.
const FoundedYear = z
  .number()
  .int()
  .min(PRODUCER_FOUNDED_YEAR_MIN)
  .refine((year) => year <= new Date().getUTCFullYear(), {
    message: 'foundedYear cannot be in the future',
  });

// Round 4 set 3 (contract §5.1) limits.
export const PRODUCER_CONTACT_NAME_MIN = 2;
export const PRODUCER_CONTACT_NAME_MAX = 80;
export const PRODUCER_JOB_TITLE_MIN = 2;
export const PRODUCER_JOB_TITLE_MAX = 80;
export const PRODUCER_ABOUT_MAX = 1000;

/**
 * The platforms a producer's links can carry on the wire; their site goes in
 * `website`, not here. Saving keeps every one of these the server returned.
 */
export const PRODUCER_SOCIAL_PLATFORMS = SocialPlatformValues.filter((p) => p !== 'WEBSITE');

/** The rows the producer editors offer (LINKEDIN only once LINKEDIN_EDITABLE). */
export const PRODUCER_EDITABLE_SOCIAL_PLATFORMS = SOCIAL_EDITABLE_PLATFORMS.filter((p) => p !== 'WEBSITE');

/** Talent's SocialLink rules, WEBSITE not allowed (contract §5.1). */
export const ProducerSocialLinksInput = SocialLinksInput.superRefine((links, ctx) => {
  links.forEach((link, index) => {
    if (link.platform === 'WEBSITE') {
      ctx.addIssue({
        code: 'custom',
        path: [index, 'platform'],
        message: 'WEBSITE is not a producer social link; use website',
      });
    }
  });
});

// --- UX phase B3b (contract "Producer fields") ---------------------------
export const PRODUCER_WEBSITE_MAX_LENGTH = 300;
export const PRODUCER_PORTFOLIO_LINKS_MAX = 5;

// The https scheme in any case, no whitespace anywhere, no userinfo
// (user@), and a dotted host with an optional port. A regex rather than
// URL: React Native's URL parses differently from Node's, and this rule
// must give the same answer in the app and in the tests.
const HTTPS_URL = /^https:\/\/([^\s/?#@]+)(?:[/?#]\S*)?$/i;
const HOST_WITH_PORT = /^([^\s.:]+(?:\.[^\s.:]+)+)(?::\d{1,5})?$/u;

/** An https URL with a host (a dotted name), what the website rule takes. */
export function isHttpsUrlWithHost(value: string): boolean {
  const match = HTTPS_URL.exec(value);
  return match !== null && HOST_WITH_PORT.test(match[1]);
}

/**
 * The website rule: trimmed, at most 300 characters, an https URL with a
 * host; `http://` is taken and stored as `https://`.
 */
export const HttpsLink = z
  .string()
  .trim()
  .max(PRODUCER_WEBSITE_MAX_LENGTH)
  .transform((value) => (/^http:\/\//i.test(value) ? `https://${value.slice('http://'.length)}` : value))
  .refine(isHttpsUrlWithHost, { message: 'must be an https URL with a host' });

/** Up to five links, each with the website rule; repeats dropped. */
export const PortfolioLinksInput = z
  .array(HttpsLink)
  .max(PRODUCER_PORTFOLIO_LINKS_MAX)
  .transform((links) => Array.from(new Set(links)));

/** ISO 3166-1 alpha-2, any case in, upper case stored. */
export const CountryInput = z
  .string()
  .trim()
  .transform((value) => value.toUpperCase())
  .pipe(z.enum(COUNTRY_CODES));

const ContactName = z.string().trim().min(PRODUCER_CONTACT_NAME_MIN).max(PRODUCER_CONTACT_NAME_MAX);
const JobTitle = z.string().trim().min(PRODUCER_JOB_TITLE_MIN).max(PRODUCER_JOB_TITLE_MAX);
const About = z.string().trim().max(PRODUCER_ABOUT_MAX);

const ProducerProfileFields = z.object({
  companyName: z.string().trim().min(2).max(120),
  // Round 4 set 3: optional — exactly one of companyType | accountGroup is
  // required on create. The new app sends accountGroup; companyType is what
  // it sends to a server without the account-type list (§5.4).
  companyType: z.enum(ProducerCompanyTypeValues).optional(),
  // Round 4 set 2. Optional: the server derives it from the group and
  // answers 400 VALIDATION_FAILED when a sent value disagrees.
  entityType: z.enum(ProducerEntityTypeValues).optional(),
  // B3b: by the country (checkProducerPlace). In EG the governorate is an
  // EgyptGovernorates key (Q2.9: localised client-side) and the city free
  // text; anywhere else both are free text of 1–80 characters.
  city: z.string().trim().min(1),
  governorate: z.string().trim().min(1),
  website: HttpsLink.optional(),
  foundedYear: FoundedYear.optional(),
  // --- Round 4 set 3 (contract §5.1) -----------------------------------
  accountGroup: z.enum(ProducerAccountGroupValues).optional(),
  /** A non-archived type in accountGroup; absent → the group's default. */
  accountTypeKey: z.string().min(1).max(PRODUCER_ACCOUNT_TYPE_KEY_MAX_LENGTH).optional(),
  /** Organisations only (400 VALIDATION_FAILED for an INDIVIDUAL). */
  contactName: ContactName.optional(),
  /** Organisations only. */
  jobTitle: JobTitle.optional(),
  about: About.optional(),
  socialLinks: ProducerSocialLinksInput.optional(),
  // --- UX phase B3b. A server before it does not take these keys. --------
  country: CountryInput.optional(),
  portfolioLinks: PortfolioLinksInput.optional(),
});

/** The free-text governorate and city outside Egypt (B3b). */
export const PRODUCER_PLACE_MAX_LENGTH = 80;
/** The country a producer is in until one is sent. */
export const DEFAULT_PRODUCER_COUNTRY = 'EG';

// Control, bidi and invisible characters, which the server strips from a
// free-text place: every control (Cc) and format (Cf) character.
const PLACE_STRIPPED = /[\p{Cc}\p{Cf}]/gu;

/** A free-text governorate or city as the server stores it: stripped and trimmed. */
export function cleanProducerPlace(value: string): string {
  return value.replace(PLACE_STRIPPED, '').trim();
}

export function isEgyptGovernorate(value: string): boolean {
  return (EgyptGovernorates as readonly string[]).includes(value);
}

/**
 * The governorate and city rules for a body whose country is known (the one
 * sent, or EG on create). In EG the governorate must be a listed key;
 * anywhere else both are free text, 1–80 characters once cleaned. With no
 * country (an update that does not send one) the server decides by the
 * stored one. A move to EG without a listed governorate stored is refused
 * by the server at `governorate` too.
 */
function checkProducerPlace(
  input: { readonly governorate?: string; readonly city?: string },
  country: string | undefined,
  ctx: z.RefinementCtx,
): void {
  if (country === undefined) return;
  if (country === DEFAULT_PRODUCER_COUNTRY) {
    if (input.governorate !== undefined && !isEgyptGovernorate(input.governorate)) {
      ctx.addIssue({ code: 'custom', path: ['governorate'], message: 'governorate must be an EgyptGovernorates key in EG' });
    }
    return;
  }
  for (const key of ['governorate', 'city'] as const) {
    const value = input[key];
    if (value === undefined) continue;
    const length = cleanProducerPlace(value).length;
    if (length < 1 || length > PRODUCER_PLACE_MAX_LENGTH) {
      ctx.addIssue({
        code: 'custom',
        path: [key],
        message: `${key} must be 1-${PRODUCER_PLACE_MAX_LENGTH} characters outside EG`,
      });
    }
  }
}

export const CreateProducerProfileInput = ProducerProfileFields.superRefine((input, ctx) => {
  checkProducerPlace(input, input.country ?? DEFAULT_PRODUCER_COUNTRY, ctx);
  const sent = Number(input.companyType !== undefined) + Number(input.accountGroup !== undefined);
  if (sent !== 1) {
    ctx.addIssue({
      code: 'custom',
      path: ['accountGroup'],
      message: 'exactly one of companyType or accountGroup is required',
    });
  }
});
export type CreateProducerProfileInput = z.infer<typeof CreateProducerProfileInput>;

export const UpdateProducerProfileInput = ProducerProfileFields.partial().extend({
  // Null clears each of these. `logoKey` is the key from the logo presign.
  website: HttpsLink.nullable().optional(),
  foundedYear: FoundedYear.nullable().optional(),
  logoKey: z.string().trim().min(1).max(300).nullable().optional(),
  contactName: ContactName.nullable().optional(),
  jobTitle: JobTitle.nullable().optional(),
  about: About.nullable().optional(),
  /** B3b: null stores []. */
  portfolioLinks: PortfolioLinksInput.nullable().optional(),
}).superRefine((input, ctx) => checkProducerPlace(input, input.country, ctx));
export type UpdateProducerProfileInput = z.infer<typeof UpdateProducerProfileInput>;

export const ProducerPublicView = z.object({
  id: z.string(),
  companyName: z.string(),
  companyType: z.enum(ProducerCompanyTypeValues),
  governorate: z.string(),
  website: z.string().url().nullable(),
  verified: z.boolean(),
  // ON-SET Phase 9. Both null for a producer who never said.
  logoUrl: z.string().url().nullable(),
  foundedYear: z.number().int().nullable(),
  // Cached reputation. Null avg until the first rating lands (count 0)
  // so clients can hide the stars instead of showing a fake 0.0.
  ratingAvg: z.number().nullable(),
  ratingCount: z.number().int(),

  // --- Trust surfaces (ON-SET Phase 6) ---------------------------------
  // "Film Syndicate licence #4471 · checked 12 Jun 2026". Both null for a
  // producer verified before Phase 6 recorded reference numbers.
  referenceNumber: z.string().nullable(),
  verifiedAt: z.string().nullable(),
  projectsCount: z.number().int(),
  // Talent-reported, NOT platform-verified — copy must say so. Null below
  // the minimum sample; render "not enough data", never "0%".
  paidOnTimePct: z.number().int().min(0).max(100).nullable(),

  // --- Round 4 set 3 (contract §5.1) -------------------------------------
  // Optional: absent on a server from before them. Labels resolve from the
  // cached account-type list; an unknown key hides the line.
  accountGroup: z.enum(ProducerAccountGroupValues).optional(),
  accountTypeKey: z.string().optional(),
  about: z.string().nullable().optional(),
  socialLinks: z.array(SocialLink).optional(),

  // --- UX phase B3b: every audience. Optional: absent on an older server. -
  country: z.string().optional(),
  portfolioLinks: z.array(z.string()).optional(),
});
export type ProducerPublicView = z.infer<typeof ProducerPublicView>;

/**
 * What the producer sees of their OWN account (ON-SET Phase 9).
 *
 * `city` is absent from ProducerPublicView on purpose — light contexts like
 * the Explore card should not pay for it — but the account screen and its
 * edit form both need it. Reading the public shape here is what left the
 * edit form with an empty city and a permanently disabled Save button.
 */
export const ProducerOwnView = ProducerPublicView.extend({
  // Round 4 set 2. Absent on a server from before it: read it through
  // producerEntityType (src/lib/producer-verification), never directly.
  entityType: z.enum(ProducerEntityTypeValues).optional(),
  city: z.string(),
  memberSince: z.string().datetime(),
  // Round 4 set 3: the contact person — the producer and admins only, never
  // in the public view. Absent on an older server.
  contactName: z.string().nullable().optional(),
  jobTitle: z.string().nullable().optional(),
  // UX phase B3b: the account phone, owner only and read-only here (it is
  // written by PUT /v1/me/phone). Absent on an older server.
  phone: z.string().nullable().optional(),
});
export type ProducerOwnView = z.infer<typeof ProducerOwnView>;

/**
 * Lifetime numbers for the producer's own account screen. Everything here
 * is work that happened: a project once published, a booking once
 * completed. Nothing moves by drafting, spending or intending.
 */
export const ProducerLifetimeStats = z.object({
  projectsPublished: z.number().int(),
  rolesCast: z.number().int(),
  /** Distinct people, not jobs. */
  talentBooked: z.number().int(),
  applicationsReceived: z.number().int(),
});
export type ProducerLifetimeStats = z.infer<typeof ProducerLifetimeStats>;

/**
 * Plan preview. Nothing here starts a payment, and `priceEgpPerMonth` is
 * null until a deployment configures one — the screen says pricing is not
 * final rather than rendering a figure nobody approved.
 */
export const ProducerPlanView = z.object({
  id: z.literal('PRO'),
  priceEgpPerMonth: z.number().int().positive().nullable(),
  featureKeys: z.array(z.string()),
});
export type ProducerPlanView = z.infer<typeof ProducerPlanView>;
