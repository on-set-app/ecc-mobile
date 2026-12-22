import {
  cleanProducerPlace,
  DEFAULT_PRODUCER_COUNTRY,
  isEgyptGovernorate,
  PRODUCER_PLACE_MAX_LENGTH,
  PRODUCER_PORTFOLIO_LINKS_MAX,
  type ProducerOwnView,
} from '../shared/dto/producer';
import {
  PRODUCER_GROUP_COMPANY_TYPE,
  ProducerEntityTypes,
  type ProducerAccountGroup,
  type ProducerCompanyType,
} from '../shared/enums';
import type { ProducerAccountTypeTaxonomyView } from '../shared/taxonomy/producer-account-types';

import {
  accountGroupEntityType,
  accountTypeMissing,
  activeAccountTypes,
  producerAccountGroupOf,
  resolveAccountTypeKey,
} from './producer-account-types';
import type { ProducerWizardMode } from './producer-onboarding-flow';
import { socialUrlToHandle } from './social-links';
import { toProducerSocialLinks, type ProducerSocialRaw } from './producer-profile-form';

// =============================================================================
// Edit company profile (round 4 set 3, contract §5.1/§5.2) — the PATCH
// /producers/me body. Pure.
//
//   legacy  (a server without the account-type list) — the set-2 body,
//           `companyType` and nothing new.
//   current — `accountGroup`, never `companyType`. The type is sent only
//           when the group or the type changed, so a type the admin archived
//           later doesn't block an unrelated save. The contact person is
//           required (and sent) for an organisation that had one, that has
//           just become an organisation, or that is filling one in; an older
//           organisation without one can still save without adding it (both
//           left out). An independent professional's is cleared (null) when
//           there was one. `about` and `socialLinks` are always sent: empty
//           clears them (socialLinks is a full-array replace).
//
// UX phase B3b: the website goes only when changed (a stored one from
// before the https rule is kept as it is; emptied is null), and to a server
// that has them, the country and the portfolio links (a full replace of up
// to five, empty rows left out).
//
// B3b (head 30ae36b): the governorate and city follow the effective country
// (the one picked, else the stored one, else EG). In EG the governorate is
// picked from the list (required); anywhere else both are free text, 1–80
// characters, sent cleaned (control, bidi and invisible characters out).
// Moving to EG keeps a listed governorate and clears any other, so the
// picker asks for one; moving away keeps the values as stored, in the text
// fields.
// =============================================================================

export interface ProducerEditDraft {
  readonly companyName: string;
  readonly companyType: ProducerCompanyType;
  readonly group: ProducerAccountGroup;
  readonly accountTypeKey: string | null;
  readonly governorate: string;
  readonly city: string;
  readonly website: string;
  /** Empty string = "did not say", which is not the same as a year. */
  readonly foundedYear: string;
  readonly contactName: string;
  readonly jobTitle: string;
  readonly about: string;
  readonly socialRaw: ProducerSocialRaw;
  /**
   * The stored code as it came (a code this build does not know is kept, and
   * shown as the code); null when the server does not store a country (before B3b).
   */
  readonly country: string | null;
  /** The portfolio link boxes as typed (up to five). */
  readonly portfolioLinks: readonly string[];
}

/** The form as the profile stands. */
export function producerEditDraftOf(profile: ProducerOwnView): ProducerEditDraft {
  const socialRaw: Partial<Record<string, string>> = {};
  for (const link of profile.socialLinks ?? []) socialRaw[link.platform] = socialUrlToHandle(link);
  return {
    companyName: profile.companyName,
    companyType: profile.companyType,
    group: producerAccountGroupOf(profile),
    accountTypeKey: profile.accountTypeKey ?? null,
    governorate: profile.governorate,
    city: profile.city,
    website: profile.website ?? '',
    foundedYear: profile.foundedYear !== null ? String(profile.foundedYear) : '',
    contactName: profile.contactName ?? '',
    jobTitle: profile.jobTitle ?? '',
    about: profile.about ?? '',
    socialRaw,
    country: profile.country ?? null,
    portfolioLinks: profile.portfolioLinks ?? [],
  };
}

/** Whether this draft's group is an organisation (it has a contact person). */
export function editAsksContactPerson(
  mode: ProducerWizardMode,
  taxonomy: ProducerAccountTypeTaxonomyView,
  group: ProducerAccountGroup,
): boolean {
  return mode === 'current' && accountGroupEntityType(taxonomy, group) === ProducerEntityTypes.COMPANY;
}

const filled = (value: string) => value.trim().length > 0;

/**
 * Whether Save must have a contact person: an organisation that had one,
 * that becomes one with this save, or that has started typing one. An older
 * organisation that never had one is not forced to add it.
 */
export function editRequiresContactPerson(
  draft: ProducerEditDraft,
  original: ProducerEditDraft,
  options: { readonly mode: ProducerWizardMode; readonly taxonomy: ProducerAccountTypeTaxonomyView },
): boolean {
  if (!editAsksContactPerson(options.mode, options.taxonomy, draft.group)) return false;
  const becameOrganisation = !editAsksContactPerson(options.mode, options.taxonomy, original.group);
  return (
    becameOrganisation ||
    filled(original.contactName) ||
    filled(original.jobTitle) ||
    filled(draft.contactName) ||
    filled(draft.jobTitle)
  );
}

/**
 * A group pick in Edit: back to the original group restores its type (so
 * nothing reads as changed); another group keeps the type only if it is one
 * of that group's.
 */
export function withEditGroup(
  draft: ProducerEditDraft,
  original: ProducerEditDraft,
  group: ProducerAccountGroup,
  taxonomy: ProducerAccountTypeTaxonomyView,
): ProducerEditDraft {
  const accountTypeKey =
    group === original.group
      ? original.accountTypeKey
      : activeAccountTypes(taxonomy, group).some((t) => t.key === draft.accountTypeKey)
        ? draft.accountTypeKey
        : null;
  return { ...draft, group, companyType: PRODUCER_GROUP_COMPANY_TYPE[group], accountTypeKey };
}

/** The picked group has several types and none of them is picked. */
export function editAccountTypeMissing(
  draft: ProducerEditDraft,
  original: ProducerEditDraft,
  taxonomy: ProducerAccountTypeTaxonomyView,
): boolean {
  const unchanged = draft.group === original.group && draft.accountTypeKey === original.accountTypeKey;
  return !unchanged && accountTypeMissing(taxonomy, draft.group, draft.accountTypeKey);
}

export function buildProducerUpdate(
  draft: ProducerEditDraft,
  original: ProducerEditDraft,
  options: { readonly mode: ProducerWizardMode; readonly taxonomy: ProducerAccountTypeTaxonomyView },
): Record<string, unknown> {
  const website = draft.website.trim();
  const founded = draft.foundedYear.trim();
  const body: Record<string, unknown> = {
    companyName: draft.companyName.trim(),
    governorate: editPlaceIsFreeText(draft) ? cleanProducerPlace(draft.governorate) : draft.governorate,
    city: editPlaceIsFreeText(draft) ? cleanProducerPlace(draft.city) : draft.city.trim(),
    website: website === original.website.trim() ? undefined : website.length > 0 ? website : null,
    // Cleared explicitly rather than omitted: a producer who deletes the
    // year means "I no longer want this shown".
    foundedYear: founded.length > 0 ? Number.parseInt(founded, 10) : null,
  };
  if (options.mode === 'legacy') {
    body.companyType = draft.companyType;
    return withoutUndefined(body);
  }
  body.accountGroup = draft.group;
  if (draft.group !== original.group || draft.accountTypeKey !== original.accountTypeKey) {
    body.accountTypeKey = resolveAccountTypeKey(options.taxonomy, draft.group, draft.accountTypeKey);
  }
  if (editAsksContactPerson(options.mode, options.taxonomy, draft.group)) {
    if (editRequiresContactPerson(draft, original, options)) {
      body.contactName = draft.contactName.trim();
      body.jobTitle = draft.jobTitle.trim();
    }
  } else {
    if (original.contactName.trim().length > 0) body.contactName = null;
    if (original.jobTitle.trim().length > 0) body.jobTitle = null;
  }
  const about = draft.about.trim();
  body.about = about.length > 0 ? about : null;
  body.socialLinks = toProducerSocialLinks(draft.socialRaw);
  if (draft.country !== null) {
    // Only a country the producer picked: an unknown stored code stays as it is.
    if (draft.country !== original.country) body.country = draft.country;
    body.portfolioLinks = portfolioLinksToSend(draft.portfolioLinks).links;
  }
  return withoutUndefined(body);
}

/**
 * The portfolio list as sent, and the box each sent link came from: empty
 * boxes left out, http upgraded to https and repeats dropped (the first box
 * wins), as the schema and the server do. A refusal at
 * `portfolioLinks.<i>` names a sent index; `boxOf[i]` is its box.
 */
export function portfolioLinksToSend(boxes: readonly string[]): {
  readonly links: string[];
  readonly boxOf: number[];
} {
  const links: string[] = [];
  const boxOf: number[] = [];
  const seen = new Set<string>();
  boxes.forEach((box, index) => {
    const trimmed = box.trim();
    if (trimmed.length === 0) return;
    const normalised = /^http:\/\//i.test(trimmed) ? `https://${trimmed.slice('http://'.length)}` : trimmed;
    if (seen.has(normalised)) return;
    seen.add(normalised);
    links.push(trimmed);
    boxOf.push(index);
  });
  return { links, boxOf };
}

/**
 * Issues (the shared schema's or the server's) with each `portfolioLinks.<i>`
 * path moved to the box that link came from; other issues as they are.
 */
export function issuesAtPortfolioBoxes<T extends { readonly path: readonly PropertyKey[] }>(
  issues: readonly T[],
  boxes: readonly string[],
): T[] {
  const { boxOf } = portfolioLinksToSend(boxes);
  return issues.map((issue) => {
    const [head, index, ...rest] = issue.path;
    // A server issue's index can arrive as a number or a numeric string.
    const sent = typeof index === 'number' ? index : typeof index === 'string' && /^\d+$/.test(index) ? Number(index) : -1;
    if (head !== 'portfolioLinks' || boxOf[sent] === undefined) return issue;
    return { ...issue, path: [head, boxOf[sent], ...rest] };
  });
}

/** Room for another portfolio link box. */
export function canAddPortfolioLink(links: readonly string[]): boolean {
  return links.length < PRODUCER_PORTFOLIO_LINKS_MAX;
}

function withoutUndefined(body: Record<string, unknown>): Record<string, unknown> {
  for (const key of Object.keys(body)) if (body[key] === undefined) delete body[key];
  return body;
}

// -----------------------------------------------------------------------------
// Governorate and city by country (B3b)
// -----------------------------------------------------------------------------

/** The country the place rules follow: the picked or stored one, else EG. */
export function editCountry(draft: Pick<ProducerEditDraft, 'country'>): string {
  return (draft.country ?? DEFAULT_PRODUCER_COUNTRY).toUpperCase();
}

/** Free-text governorate and city (any country but EG). */
export function editPlaceIsFreeText(draft: Pick<ProducerEditDraft, 'country'>): boolean {
  return editCountry(draft) !== DEFAULT_PRODUCER_COUNTRY;
}

/** How a listed governorate and city read as text in the UI language. */
export interface PlaceLabels {
  readonly governorate: (key: string) => string;
  readonly city: (value: string) => string;
}

/**
 * A country pick. Into EG: a listed governorate stays (the draft's, else the
 * stored one with its city); any other is cleared, so the picker asks for
 * one. Out of EG: the values stay (the stored ones if the draft was
 * cleared), now as text; a governorate still a listed key, untouched, reads
 * as its name in the UI language (with its city), and whatever the text
 * fields end up holding is sent.
 */
export function withEditCountry(
  draft: ProducerEditDraft,
  original: ProducerEditDraft,
  country: string,
  labels?: PlaceLabels,
): ProducerEditDraft {
  const next = { ...draft, country };
  if (editPlaceIsFreeText(next) === editPlaceIsFreeText(draft)) return next;
  if (!editPlaceIsFreeText(next)) {
    if (isEgyptGovernorate(draft.governorate)) return next;
    if (isEgyptGovernorate(original.governorate)) {
      return { ...next, governorate: original.governorate, city: original.city };
    }
    return { ...next, governorate: '', city: '' };
  }
  const kept =
    draft.governorate.trim().length > 0
      ? next
      : { ...next, governorate: original.governorate, city: original.city };
  if (labels === undefined || !isEgyptGovernorate(kept.governorate)) return kept;
  return { ...kept, governorate: labels.governorate(kept.governorate), city: labels.city(kept.city) };
}

export type PlaceIssue = 'governorateMissing' | 'cityMissing' | 'governorateLength' | 'cityLength';

/** What is wrong with the governorate and city for the draft's country. */
export function editPlaceIssues(draft: ProducerEditDraft): {
  readonly governorate?: PlaceIssue;
  readonly city?: PlaceIssue;
} {
  if (!editPlaceIsFreeText(draft)) {
    if (!isEgyptGovernorate(draft.governorate)) return { governorate: 'governorateMissing' };
    return draft.city.trim().length < 1 ? { city: 'cityMissing' } : {};
  }
  const out: { governorate?: PlaceIssue; city?: PlaceIssue } = {};
  const outside = (value: string) => {
    const length = cleanProducerPlace(value).length;
    return length < 1 || length > PRODUCER_PLACE_MAX_LENGTH;
  };
  if (outside(draft.governorate)) out.governorate = 'governorateLength';
  if (outside(draft.city)) out.city = 'cityLength';
  return out;
}
