import { z } from 'zod';

import { ProjectTypeValues, type ProjectType } from '../enums';
import { LocalizedLabelView } from './skill-taxonomy';

// =============================================================================
// Project types (round 4 set 3, contract §3.1/§3.3/§3.4) — public read.
// -----------------------------------------------------------------------------
// GET /v1/taxonomy/project-types → ProjectTypeTaxonomyView,
// ETag "project-types-r<revision>", If-None-Match → 304; the same
// revisioned-list rules as GET /v1/taxonomy/skills.
//
// Admins manage both the groups and the types under them. A type is keyed by
// a permanent UPPER_SNAKE `key` (what a project stores as `typeKey`) and is
// archived instead of deleted, so an archived type stays in the read and a
// stored key still renders. Each type names its closest old enum value
// (`legacyType`): that is what a set-2 build reads as `Project.type`, and
// what this build draws the type's tile colour and icon from.
//
// The zod schemas carry a `Schema` suffix so the contract's type names stay
// free (a same-named const + type trips no-redeclare). These are the strict
// contract shapes; an installed build parses the read tolerantly
// (src/lib/project-type-store.ts).
// =============================================================================

export const ProjectTypeViewSchema = z.object({
  id: z.string(),
  /** Permanent stored key, e.g. 'FEATURE_FILM'. Never changes; admins edit labels only. */
  key: z.string().min(1),
  label: LocalizedLabelView,
  archived: z.boolean(),
  /** The closest of the 8 old enum values (§3.4). */
  legacyType: z.enum(ProjectTypeValues),
});
export type ProjectTypeView = z.infer<typeof ProjectTypeViewSchema>;

export const ProjectTypeGroupViewSchema = z.object({
  id: z.string(),
  /** Permanent; what a `projectTypeGroup` filter carries. */
  slug: z.string().min(1),
  name: LocalizedLabelView,
  archived: z.boolean(),
  /** Display order. */
  types: z.array(ProjectTypeViewSchema),
});
export type ProjectTypeGroupView = z.infer<typeof ProjectTypeGroupViewSchema>;

export const ProjectTypeTaxonomyViewSchema = z.object({
  /** Bumped by every admin change. 0 = the bundled seed, never served. */
  revision: z.number().int().nonnegative(),
  /** Display order. */
  groups: z.array(ProjectTypeGroupViewSchema),
});
export type ProjectTypeTaxonomyView = z.infer<typeof ProjectTypeTaxonomyViewSchema>;

export function projectTypeTaxonomyEtag(revision: number): string {
  return `"project-types-r${revision}"`;
}

/**
 * §3.4: each old enum value → the type key existing projects migrated to,
 * and what a set-2 build's `type` maps to on create/update. Invariant: the
 * mapped type's `legacyType` is the old value, so a set-2 build reads back
 * the type it wrote.
 *
 * Agreed changes (2026-12-16) and the backend's #22 report: until the owner
 * sends the real list the server holds exactly the 8 old types, so the map
 * is the identity. When the list grows, the backend may point an old value at
 * a finer key; this build only uses the map to name the key of a project a
 * read did not give one (an old server's project), never to send it.
 */
export const LEGACY_PROJECT_TYPE_MAP: Readonly<Record<ProjectType, string>> = {
  FILM: 'FILM',
  TV: 'TV',
  COMMERCIAL: 'COMMERCIAL',
  SOCIAL: 'SOCIAL',
  EVENT: 'EVENT',
  MUSIC_VIDEO: 'MUSIC_VIDEO',
  WEB: 'WEB',
  SHORT_FILM: 'SHORT_FILM',
};

/** True when `value` is one of the 8 old enum values. */
export function isLegacyProjectType(value: unknown): value is ProjectType {
  return typeof value === 'string' && (ProjectTypeValues as readonly string[]).includes(value);
}

/**
 * The reverse map: a key's old enum value, read from the list itself (each
 * type carries its `legacyType`). Null when the key is not in the list.
 */
export function legacyTypeOfKey(
  taxonomy: { readonly groups: readonly { readonly types: readonly { readonly key: string; readonly legacyType: ProjectType | null }[] }[] },
  key: string,
): ProjectType | null {
  for (const group of taxonomy.groups) {
    const found = group.types.find((type) => type.key === key);
    if (found) return found.legacyType;
  }
  return null;
}

/** The one group the server starts with (backend #22). */
export const PROJECT_TYPE_GENERAL_GROUP_SLUG = 'general';

/**
 * The seed's labels: the app's own wording for the 8 old types
 * (`projects.types.*` in the locale files), so a first launch reads the same
 * as the set-2 picker did.
 */
const SEED_LABELS: Readonly<Record<ProjectType, LocalizedLabelView>> = {
  FILM: { en: 'Film', ar: 'فيلم' },
  TV: { en: 'TV', ar: 'تلفزيون' },
  COMMERCIAL: { en: 'Commercial', ar: 'إعلان' },
  SOCIAL: { en: 'Social', ar: 'مواقع التواصل' },
  EVENT: { en: 'Event', ar: 'حدث' },
  MUSIC_VIDEO: { en: 'Music video', ar: 'فيديو كليب' },
  WEB: { en: 'Web', ar: 'محتوى إلكتروني' },
  SHORT_FILM: { en: 'Short film', ar: 'فيلم قصير' },
};

/**
 * Revision 0: the bundled first-launch/offline copy. Hand-ported: the
 * mobile session cannot read the backend's PROJECT_TYPE_TAXONOMY_SEED.
 *
 * Known (backend #22 report + Agreed changes): one group, slug 'general';
 * the 8 old types; keys equal to the old values (identity map); each type's
 * `legacyType` is itself.
 * Guessed: the group's name ("General" / «عام»), the type labels (the app's
 * own), the order (the enum's), and the ids (local — the app only ever
 * stores or sends `key` and `slug`). The server's copy replaces all of it on
 * the first successful read.
 */
export const PROJECT_TYPE_TAXONOMY_SEED: ProjectTypeTaxonomyView = {
  revision: 0,
  groups: [
    {
      id: `seed-group-${PROJECT_TYPE_GENERAL_GROUP_SLUG}`,
      slug: PROJECT_TYPE_GENERAL_GROUP_SLUG,
      name: { en: 'General', ar: 'عام' },
      archived: false,
      types: ProjectTypeValues.map((legacyType) => ({
        id: `seed-${LEGACY_PROJECT_TYPE_MAP[legacyType]}`,
        key: LEGACY_PROJECT_TYPE_MAP[legacyType],
        label: SEED_LABELS[legacyType],
        archived: false,
        legacyType,
      })),
    },
  ],
};
