import {
  HttpsLink,
  PRODUCER_ABOUT_MAX,
  PRODUCER_CONTACT_NAME_MAX,
  PRODUCER_CONTACT_NAME_MIN,
  PRODUCER_JOB_TITLE_MAX,
  PRODUCER_JOB_TITLE_MIN,
  PRODUCER_SOCIAL_PLATFORMS,
} from '../shared/dto/producer';
import type { SocialLink } from '../shared/dto/talent';
import {
  PRODUCER_GROUP_COMPANY_TYPE,
  ProducerEntityTypes,
  type ProducerAccountGroup,
  type SocialPlatform,
} from '../shared/enums';
import type { ProducerAccountTypeTaxonomyView } from '../shared/taxonomy/producer-account-types';
import { phoneInputToE164 } from './phone-input';
import { accountGroupEntityType, resolveAccountTypeKey } from './producer-account-types';
import type { ProducerWizardMode } from './producer-onboarding-flow';
import { normalizeSocialInput } from './social-links';

// =============================================================================
// The producer setup form ("Producer information" with the company details),
// checked field by field (round 4, F) and turned into the create request
// (set 3, contract §5.1/§5.4). Returns copy keys per field — the screen
// translates them and useFormErrors decides when each is shown. Pure.
// =============================================================================

/** Screen order, so the first error is the topmost. */
export const PRODUCER_PROFILE_FIELDS = [
  'accountType',
  'companyName',
  'website',
  'contactName',
  'jobTitle',
  'phone',
  'location',
  'about',
  'socialLinks',
  'portfolioLink',
] as const;

export type ProducerProfileField = (typeof PRODUCER_PROFILE_FIELDS)[number];

export const PRODUCER_PROFILE_ERROR_COPY = {
  accountType: 'setup.producer.errors.accountType',
  companyName: 'producerWizard.errors.companyName',
  contactName: 'producerWizard.errors.contactName',
  jobTitle: 'producerWizard.errors.jobTitle',
  location: 'producerWizard.errors.location',
  website: 'producerWizard.errors.website',
  phone: 'validation.phone.invalidFormat',
  about: 'producerWizard.errors.about',
  socialLinks: 'producerWizard.errors.socialLinks',
  portfolioLink: 'setup.producer.errors.portfolio',
} as const satisfies Record<ProducerProfileField, string>;

/** A website or portfolio link that gives out a phone number (B3b). */
export const PRODUCER_LINK_PHONE_COPY = 'producerWizard.errors.linkPhone';

/** The shortest company or trading name the server takes. */
export const COMPANY_NAME_MIN = 2;

/** Free text per social platform (@handle, handle or a link). */
export type ProducerSocialRaw = Readonly<Partial<Record<SocialPlatform, string>>>;

export interface ProducerProfileDraft {
  readonly group: ProducerAccountGroup | null;
  /** The type picked with the group; null when none was picked. */
  readonly accountTypeKey: string | null;
  readonly companyName: string;
  readonly contactName: string;
  readonly jobTitle: string;
  readonly governorate: string | null;
  readonly city: string | null;
  readonly website: string;
  /** Digits after the "+20 " prefix. */
  readonly phone: string;
  readonly about: string;
  readonly socialRaw: ProducerSocialRaw;
  /** One link to the producer's work (B3b portfolioLinks); optional. */
  readonly portfolioLink: string;
}

/**
 * An optional website (UX phase B3b): empty is fine; anything typed is an
 * https link with a host (http:// is taken and stored as https://).
 */
export function isOptionalWebsiteValid(value: string): boolean {
  const trimmed = value.trim();
  return trimmed.length === 0 || HttpsLink.safeParse(trimmed).success;
}

/** Hosts whose links open a chat with a phone number (and their subdomains). */
const PHONE_LINK_HOSTS = ['wa.me', 'whatsapp.com', 'viber.com', 'viber.click'] as const;
const TELEGRAM_HOSTS = ['t.me', 'www.t.me'] as const;
// https://host[:port]/path…, the scheme in any case (http too: the schema upgrades it).
const LINK_PARTS = /^https?:\/\/([^\s/?#@:]+)(?::\d+)?([/?#]\S*)?$/i;

/**
 * A link that gives out a phone number, as far as the app checks (B3b):
 * WhatsApp (wa.me, whatsapp.com), Viber (viber.com, viber.click), their
 * subdomains, and Telegram number links (t.me/+<digits>). The server also
 * refuses a link holding a phone number in its path; its 400 at the link
 * covers that case.
 */
export function linkGivesOutPhone(value: string): boolean {
  const match = LINK_PARTS.exec(value.trim());
  if (match === null) return false;
  const host = match[1].toLowerCase().replace(/\.$/, '');
  if (PHONE_LINK_HOSTS.some((h) => host === h || host.endsWith(`.${h}`))) return true;
  return (TELEGRAM_HOSTS as readonly string[]).includes(host) && /^\/\+\d+(?:[/?#]|$)/.test(match[2] ?? '');
}

/** Platforms whose typed value is not a handle or link for that platform. */
export function invalidProducerSocialPlatforms(raw: ProducerSocialRaw): SocialPlatform[] {
  return PRODUCER_SOCIAL_PLATFORMS.filter((platform) => {
    const value = (raw[platform] ?? '').trim();
    return value.length > 0 && normalizeSocialInput(platform, value) === null;
  });
}

/** The wire list: canonical URLs in platform order, empty and invalid rows left out. */
export function toProducerSocialLinks(raw: ProducerSocialRaw): SocialLink[] {
  const links: SocialLink[] = [];
  for (const platform of PRODUCER_SOCIAL_PLATFORMS) {
    const url = normalizeSocialInput(platform, raw[platform] ?? '');
    if (url !== null) links.push({ platform, url });
  }
  return links;
}

/** Trimmed length outside min..max. */
export function lengthOutside(value: string, min: number, max: number): boolean {
  const length = value.trim().length;
  return length < min || length > max;
}

/**
 * Whether the contact person (name and job title) is asked for: organisations
 * only, and only where the server has the fields (contract §5.1).
 */
export function asksContactPerson(
  mode: ProducerWizardMode,
  taxonomy: ProducerAccountTypeTaxonomyView,
  group: ProducerAccountGroup | null,
): boolean {
  if (mode !== 'current' || !group) return false;
  return accountGroupEntityType(taxonomy, group) === ProducerEntityTypes.COMPANY;
}

/** Copy keys for every field that is missing or wrong right now. */
export function producerProfileIssues(
  input: ProducerProfileDraft,
  options: { readonly contactPerson: boolean },
): Partial<Record<ProducerProfileField, string>> {
  const issues: Partial<Record<ProducerProfileField, string>> = {};
  if (!input.group) issues.accountType = PRODUCER_PROFILE_ERROR_COPY.accountType;
  if (input.companyName.trim().length < COMPANY_NAME_MIN) {
    issues.companyName = PRODUCER_PROFILE_ERROR_COPY.companyName;
  }
  if (options.contactPerson) {
    if (lengthOutside(input.contactName, PRODUCER_CONTACT_NAME_MIN, PRODUCER_CONTACT_NAME_MAX)) {
      issues.contactName = PRODUCER_PROFILE_ERROR_COPY.contactName;
    }
    if (lengthOutside(input.jobTitle, PRODUCER_JOB_TITLE_MIN, PRODUCER_JOB_TITLE_MAX)) {
      issues.jobTitle = PRODUCER_PROFILE_ERROR_COPY.jobTitle;
    }
  }
  if (phoneInputToE164(input.phone) === null) issues.phone = PRODUCER_PROFILE_ERROR_COPY.phone;
  if (!input.governorate || !input.city) issues.location = PRODUCER_PROFILE_ERROR_COPY.location;
  if (input.about.trim().length > PRODUCER_ABOUT_MAX) issues.about = PRODUCER_PROFILE_ERROR_COPY.about;
  if (!isOptionalWebsiteValid(input.website)) issues.website = PRODUCER_PROFILE_ERROR_COPY.website;
  else if (linkGivesOutPhone(input.website)) issues.website = PRODUCER_LINK_PHONE_COPY;
  if (invalidProducerSocialPlatforms(input.socialRaw).length > 0) {
    issues.socialLinks = PRODUCER_PROFILE_ERROR_COPY.socialLinks;
  }
  if (!isOptionalWebsiteValid(input.portfolioLink)) issues.portfolioLink = PRODUCER_PROFILE_ERROR_COPY.portfolioLink;
  else if (linkGivesOutPhone(input.portfolioLink)) issues.portfolioLink = PRODUCER_LINK_PHONE_COPY;
  return issues;
}

/**
 * The POST /producers/me body, before the schema checks it.
 *   legacy  — the set-2 body: `companyType` and none of the set-3 fields;
 *   current — `accountGroup` (never `companyType`: exactly one is allowed),
 *             the resolved type, the contact person for organisations, and
 *             the optional extras (about, social links, the portfolio
 *             link) only when filled in.
 */
export function buildCreateProducerProfile(
  draft: ProducerProfileDraft,
  options: {
    readonly mode: ProducerWizardMode;
    readonly taxonomy: ProducerAccountTypeTaxonomyView;
    /**
     * A type the server just refused (PRODUCER_ACCOUNT_TYPE_INVALID). Never
     * sent again: with no other choice the key is left out and the server
     * applies the group's default.
     */
    readonly refusedTypeKey?: string | null;
  },
): Record<string, unknown> {
  const website = draft.website.trim();
  const body: Record<string, unknown> = {
    companyName: draft.companyName.trim(),
    governorate: draft.governorate ?? undefined,
    city: draft.city ?? undefined,
    website: website.length > 0 ? website : undefined,
  };
  if (draft.group && options.mode === 'legacy') {
    body.companyType = PRODUCER_GROUP_COMPANY_TYPE[draft.group];
  } else if (draft.group) {
    body.accountGroup = draft.group;
    const typeKey = resolveAccountTypeKey(options.taxonomy, draft.group, draft.accountTypeKey);
    body.accountTypeKey = typeKey !== undefined && typeKey === options.refusedTypeKey ? undefined : typeKey;
    if (asksContactPerson(options.mode, options.taxonomy, draft.group)) {
      body.contactName = draft.contactName.trim();
      body.jobTitle = draft.jobTitle.trim();
    }
    const about = draft.about.trim();
    if (about.length > 0) body.about = about;
    const socialLinks = toProducerSocialLinks(draft.socialRaw);
    if (socialLinks.length > 0) body.socialLinks = socialLinks;
    const portfolio = draft.portfolioLink.trim();
    if (portfolio.length > 0) body.portfolioLinks = [portfolio];
  }
  for (const key of Object.keys(body)) if (body[key] === undefined) delete body[key];
  return body;
}
