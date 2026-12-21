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
// The producer sign-up profile step, checked field by field (round 4, F) and
// turned into the create request (set 3, contract §5.1/§5.4). Returns copy
// keys per field — the screen translates them and useFormErrors decides when
// each is shown. Pure.
// =============================================================================

/** Screen order (contract §5.3): the required answers, then the optional ones. */
export const PRODUCER_PROFILE_FIELDS = [
  'companyName',
  'contactName',
  'jobTitle',
  'phone',
  'location',
  'about',
  'website',
  'socialLinks',
] as const;

export type ProducerProfileField = (typeof PRODUCER_PROFILE_FIELDS)[number];

export const PRODUCER_PROFILE_ERROR_COPY = {
  companyName: 'producerWizard.errors.companyName',
  contactName: 'producerWizard.errors.contactName',
  jobTitle: 'producerWizard.errors.jobTitle',
  location: 'producerWizard.errors.location',
  website: 'producerWizard.errors.website',
  phone: 'validation.phone.invalidFormat',
  about: 'producerWizard.errors.about',
  socialLinks: 'producerWizard.errors.socialLinks',
} as const satisfies Record<ProducerProfileField, string>;

/** The shortest company or trading name the server takes. */
export const COMPANY_NAME_MIN = 2;

/** Free text per social platform (@handle, handle or a link). */
export type ProducerSocialRaw = Readonly<Partial<Record<SocialPlatform, string>>>;

export interface ProducerProfileDraft {
  readonly group: ProducerAccountGroup | null;
  /** The type picked on the type step; null when none was picked. */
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
}

/**
 * An optional website (UX phase B3b): empty is fine; anything typed is an
 * https link with a host (http:// is taken and stored as https://).
 */
export function isOptionalWebsiteValid(value: string): boolean {
  const trimmed = value.trim();
  return trimmed.length === 0 || HttpsLink.safeParse(trimmed).success;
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
  if (invalidProducerSocialPlatforms(input.socialRaw).length > 0) {
    issues.socialLinks = PRODUCER_PROFILE_ERROR_COPY.socialLinks;
  }
  return issues;
}

/**
 * The POST /producers/me body, before the schema checks it.
 *   legacy  — the set-2 body: `companyType` and none of the set-3 fields;
 *   current — `accountGroup` (never `companyType`: exactly one is allowed),
 *             the resolved type, the contact person for organisations, and
 *             the optional extras only when filled in.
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
  }
  for (const key of Object.keys(body)) if (body[key] === undefined) delete body[key];
  return body;
}
