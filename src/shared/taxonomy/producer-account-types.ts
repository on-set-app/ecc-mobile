import { z } from 'zod';

import {
  ProducerAccountGroupValues,
  ProducerEntityTypeValues,
  producerEntityTypeForAccountGroup,
  type ProducerAccountGroup,
} from '../enums';
import { LocalizedLabelView } from './skill-taxonomy';

// =============================================================================
// Producer account types (round 4 set 3, contract §3.6) — public read.
// -----------------------------------------------------------------------------
// GET /v1/taxonomy/producer-account-types → ProducerAccountTypeTaxonomyView,
// ETag "producer-account-types-r<revision>", If-None-Match → 304; the same
// revisioned-list rules as GET /v1/taxonomy/skills.
//
// The four groups are a fixed code list (they decide `entityType`); the types
// under them are admin-managed, keyed by a permanent UPPER_SNAKE `key`, and
// archived instead of deleted (an archived type stays in the read so a stored
// key still renders).
//
// The zod schemas carry a `Schema` suffix so the contract's type names stay
// free (a same-named const + type trips no-redeclare).
// =============================================================================

/** Contract §5.1: `accountTypeKey` is 1..64 characters. */
export const PRODUCER_ACCOUNT_TYPE_KEY_MAX_LENGTH = 64;

export const ProducerAccountTypeViewSchema = z.object({
  id: z.string(),
  /** Permanent stored key, e.g. 'MEDIA_PRODUCTION_HOUSE'. */
  key: z.string().min(1).max(PRODUCER_ACCOUNT_TYPE_KEY_MAX_LENGTH),
  label: LocalizedLabelView,
  archived: z.boolean(),
});
export type ProducerAccountTypeView = z.infer<typeof ProducerAccountTypeViewSchema>;

export const ProducerAccountGroupViewSchema = z.object({
  group: z.enum(ProducerAccountGroupValues),
  name: LocalizedLabelView,
  entityType: z.enum(ProducerEntityTypeValues),
  /** Display order. */
  types: z.array(ProducerAccountTypeViewSchema),
});
export type ProducerAccountGroupView = z.infer<typeof ProducerAccountGroupViewSchema>;

export const ProducerAccountTypeTaxonomyViewSchema = z.object({
  /** Bumped by every admin change. 0 = the bundled seed, never served. */
  revision: z.number().int().nonnegative(),
  /** Always all four groups, in display order. */
  groups: z.array(ProducerAccountGroupViewSchema),
});
export type ProducerAccountTypeTaxonomyView = z.infer<typeof ProducerAccountTypeTaxonomyViewSchema>;

export function producerAccountTypeTaxonomyEtag(revision: number): string {
  return `"producer-account-types-r${revision}"`;
}

/**
 * Agreed changes (2026-12-16): each group's default type — what a profile
 * created with a group and no type (or by a set-2 build) gets.
 */
export const PRODUCER_DEFAULT_ACCOUNT_TYPE_KEY: Readonly<Record<ProducerAccountGroup, string>> = {
  PRODUCTION_COMPANY: 'MEDIA_PRODUCTION_HOUSE',
  AGENCY: 'ADVERTISING_AGENCY',
  INDEPENDENT: 'PRODUCER',
  BRAND: 'BRAND',
};

function seedGroup(
  group: ProducerAccountGroup,
  name: LocalizedLabelView,
  typeLabel: LocalizedLabelView,
): ProducerAccountGroupView {
  const key = PRODUCER_DEFAULT_ACCOUNT_TYPE_KEY[group];
  return {
    group,
    name,
    entityType: producerEntityTypeForAccountGroup(group),
    types: [{ id: `seed-${key}`, key, label: typeLabel, archived: false }],
  };
}

/**
 * Revision 0: the bundled first-launch/offline copy. Until the owner sends
 * the real lists the server holds just the four defaults, one per group
 * (Agreed changes), so this matches it. Hand-ported: the mobile session
 * cannot read the backend's PRODUCER_ACCOUNT_TYPE_TAXONOMY_SEED, and the ids
 * here are local — the app only ever stores or sends `key`.
 */
export const PRODUCER_ACCOUNT_TYPE_TAXONOMY_SEED: ProducerAccountTypeTaxonomyView = {
  revision: 0,
  groups: [
    seedGroup(
      'PRODUCTION_COMPANY',
      { en: 'Production company', ar: 'شركة إنتاج' },
      { en: 'Media Production house', ar: 'شركة إنتاج إعلامي' },
    ),
    seedGroup(
      'BRAND',
      { en: 'Brand or direct client', ar: 'علامة تجارية أو عميل مباشر' },
      { en: 'Brand', ar: 'علامة تجارية' },
    ),
    seedGroup(
      'AGENCY',
      { en: 'Agency', ar: 'وكالة' },
      { en: 'Advertising Agency', ar: 'وكالة إعلانات' },
    ),
    seedGroup(
      'INDEPENDENT',
      { en: 'Independent professional', ar: 'محترف مستقل' },
      { en: 'Producer', ar: 'منتج' },
    ),
  ],
};
