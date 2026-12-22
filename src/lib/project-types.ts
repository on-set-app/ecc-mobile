// Relative imports: jest's logic project resolves no path aliases.
import type { ProjectType } from '../shared/enums';
import {
  LEGACY_PROJECT_TYPE_MAP,
  isLegacyProjectType,
} from '../shared/taxonomy/project-types';
import type { LocalizedLabelView } from '../shared/taxonomy/skill-taxonomy';

import type {
  ProjectTypeEntry,
  ProjectTypeIndexEntry,
  ProjectTypeList,
  ProjectTypeSupport,
} from './project-type-store';

// =============================================================================
// Project types (round 4 set 3, contract §3.3–§3.5) — pure logic.
// -----------------------------------------------------------------------------
// What a screen needs from the cached list (src/lib/project-type-store.ts):
//   - a project's type as words and a tile (`projectTypeDisplay`),
//   - the wizard's grouped picker (`projectTypePickerSections`),
//   - the create/update body for an old or new server (`projectTypeFields`),
//   - the feed filter for an old or new server
//     (`projectTypeFilterForServer`, `withProjectTypeFilter`).
// No React, no native modules.
// =============================================================================

type Translate = (key: string, options?: Record<string, unknown>) => string;
type Lang = 'en' | 'ar';

/** The words for a project whose type this build cannot name at all. */
export const PROJECT_TYPE_FALLBACK_COPY = 'projects.typePicker.unknownType';

/** The old enum's words (`projects.types.FILM` …). */
export function legacyProjectTypeCopy(type: ProjectType): string {
  return `projects.types.${type}`;
}

/** A list label in the reader's language, trimmed; the other language if that one is empty. */
export function localizedLabel(label: LocalizedLabelView, lang: Lang): string {
  const own = label[lang].trim();
  return own || label[lang === 'ar' ? 'en' : 'ar'].trim();
}

// --- Display --------------------------------------------------------------------

/** What a project, role, credit or production row carries about its type. */
export interface ProjectTypeRef {
  readonly typeKey?: string | null;
  /** The old enum value every view keeps (`type` / `projectType`). */
  readonly type?: string | null;
}

export interface ProjectTypeDisplay {
  readonly label: string;
  /**
   * The old enum value whose design tokens draw the tile (teal, plum …), or
   * null for the fallback tile (the Drama tint and film icon,
   * projectTypeGroupOf). A new type keeps its `legacyType`'s colour.
   */
  readonly tileType: ProjectType | null;
}

/**
 * `typeKey` → the list's label (archived types included) and its
 * `legacyType`'s tile. A key the list does not hold (a newer server, an
 * older copy) falls back to `type`, then to the fallback Drama-tint tile
 * and a generic word.
 */
export function projectTypeDisplay(
  ref: ProjectTypeRef,
  index: ReadonlyMap<string, ProjectTypeIndexEntry>,
  lang: Lang,
  t: Translate,
): ProjectTypeDisplay {
  const entry = ref.typeKey ? index.get(ref.typeKey) : undefined;
  const legacy = isLegacyProjectType(ref.type) ? ref.type : null;
  const label = entry
    ? localizedLabel(entry.label, lang)
    : legacy
      ? t(legacyProjectTypeCopy(legacy))
      : t(PROJECT_TYPE_FALLBACK_COPY);
  return { label: label || t(PROJECT_TYPE_FALLBACK_COPY), tileType: entry?.legacyType ?? legacy };
}

// --- The wizard's picker -------------------------------------------------------------

/** What the form holds: the key picked, and its old enum value if any. */
export interface ProjectTypeChoice {
  readonly key: string;
  readonly legacyType: ProjectType | null;
}

export interface ProjectTypePickerSection {
  readonly slug: string;
  readonly name: LocalizedLabelView;
  readonly types: readonly ProjectTypeEntry[];
}

const NO_KEYS: ReadonlySet<string> = new Set();

/**
 * Groups, then types, in the list's order, without archived nodes — except
 * `keep` (the project's current type), which stays where it is so an edit
 * shows what is stored. `exclude` drops the keys the server refused.
 * Empty groups are left out.
 */
export function projectTypePickerSections(
  taxonomy: ProjectTypeList,
  {
    keep = null,
    exclude = NO_KEYS,
  }: { keep?: string | null; exclude?: ReadonlySet<string> } = {},
): ProjectTypePickerSection[] {
  const sections: ProjectTypePickerSection[] = [];
  for (const group of taxonomy.groups) {
    const types = group.types.filter(
      (type) =>
        !exclude.has(type.key) && (type.key === keep || (!type.archived && !group.archived)),
    );
    if (types.length > 0) sections.push({ slug: group.slug, name: group.name, types });
  }
  return sections;
}

/** Group titles help only when there is more than one group to tell apart. */
export function pickerShowsGroupTitles(sections: readonly ProjectTypePickerSection[]): boolean {
  return sections.length > 1;
}

export function choiceOfEntry(entry: Pick<ProjectTypeEntry, 'key' | 'legacyType'>): ProjectTypeChoice {
  return { key: entry.key, legacyType: entry.legacyType };
}

/** An old server's picker: the 8 enum values, each its own key. */
export function legacyChoice(type: ProjectType): ProjectTypeChoice {
  return { key: type, legacyType: type };
}

/**
 * A loaded project's current type as the form holds it. A project from an
 * old server has no `typeKey`: on a new server it is named by the §3.4 map,
 * on an old one by its enum value.
 */
export function choiceOfProject(
  project: { readonly typeKey?: string | null; readonly type: ProjectType },
  index: ReadonlyMap<string, ProjectTypeIndexEntry>,
  support: ProjectTypeSupport,
): ProjectTypeChoice {
  // A row that names its key is the truth, whatever `support` last said.
  if (project.typeKey) {
    return { key: project.typeKey, legacyType: index.get(project.typeKey)?.legacyType ?? project.type };
  }
  if (support === 'unsupported') return legacyChoice(project.type);
  return { key: LEGACY_PROJECT_TYPE_MAP[project.type], legacyType: project.type };
}

/**
 * After a PROJECT_TYPE_INVALID: what the form's type becomes. The refused
 * key is dropped — back to the project's own type when that is a different
 * key not refused itself (an unchanged type is never sent, so it is safe),
 * else nothing, so "Pick a project type." blocks the next save.
 */
export function choiceAfterRefusal(
  current: ProjectTypeChoice | null,
  initial: ProjectTypeChoice | null,
  refused: ReadonlySet<string>,
): ProjectTypeChoice | null {
  if (!current || !refused.has(current.key)) return current;
  return initial && !refused.has(initial.key) ? initial : null;
}

// --- Create / update body ----------------------------------------------------------------

export type ProjectTypeFields =
  | Record<string, never>
  | { readonly typeKey: string }
  | { readonly type: ProjectType };

/**
 * The type part of a create or update body (§3.3, §3.7). Never both fields:
 *   - a server known to have the list gets `typeKey` alone (the finer key);
 *   - an old server (404), or one not heard from yet, gets the old `type`
 *     alone. Not heard from yet means no served copy on disk either, so the
 *     picker showed the bundled seed, whose keys ARE the old values: a new
 *     server maps `type` back to the same key, and nothing is lost.
 * An update sends the type only when it changed (`initial` is the
 * project's), so a project whose type was archived later stays editable.
 * Null when the choice cannot be said to this server (a new key with no old
 * value, to a server without the list): the producer picks again.
 */
export function projectTypeFields(
  choice: ProjectTypeChoice,
  support: ProjectTypeSupport,
  initial: ProjectTypeChoice | null = null,
): ProjectTypeFields | null {
  if (initial && initial.key === choice.key) return {};
  if (support === 'supported') return { typeKey: choice.key };
  return choice.legacyType ? { type: choice.legacyType } : null;
}

// --- Feed filters --------------------------------------------------------

export interface ProjectTypeFilter {
  projectType?: ProjectType;
  projectTypeKey?: string;
  projectTypeGroup?: string;
}

export type ProjectTypeFilterPick =
  | { readonly kind: 'key'; readonly key: string }
  | { readonly kind: 'group'; readonly slug: string }
  | { readonly kind: 'legacy'; readonly type: ProjectType };

/**
 * Toggle one project-type filter: picking the one already set clears it;
 * picking another replaces whichever of the three was set (§3.5: at most
 * one of `projectType` | `projectTypeKey` | `projectTypeGroup`).
 */
export function withProjectTypeFilter<F extends ProjectTypeFilter>(
  filters: F,
  pick: ProjectTypeFilterPick,
): F {
  const { projectType, projectTypeKey, projectTypeGroup, ...rest } = filters;
  const current =
    (pick.kind === 'key' && projectTypeKey === pick.key) ||
    (pick.kind === 'group' && projectTypeGroup === pick.slug) ||
    (pick.kind === 'legacy' && projectType === pick.type);
  if (current) return rest as F;
  if (pick.kind === 'key') return { ...rest, projectTypeKey: pick.key } as F;
  if (pick.kind === 'group') return { ...rest, projectTypeGroup: pick.slug } as F;
  return { ...rest, projectType: pick.type } as F;
}

/**
 * The project-type filter as this server understands it, other facets
 * untouched.
 *   - A server known to have the list takes what was picked, at most one
 *     of the three (key, then group, then the old value).
 *   - An old server (404), and one not heard from yet, get only
 *     `projectType`, as projectTypeFields does for a save: a key that is an
 *     old value is sent as one, another key as its list `legacyType`, else
 *     dropped; a group has no old equivalent and is dropped rather than sent
 *     to be refused. Safe on both servers while the seed is the identity map.
 * An old `projectType` still applied (picked while the server was old) is
 * sent as it is to both: a new server keeps its meaning (every type whose
 * legacyType it is).
 */
export function projectTypeFilterForServer<F extends ProjectTypeFilter>(
  filters: F,
  support: ProjectTypeSupport,
  index: ReadonlyMap<string, ProjectTypeIndexEntry>,
): F {
  const { projectType, projectTypeKey, projectTypeGroup, ...rest } = filters;
  if (support === 'supported') {
    if (projectTypeKey) return { ...rest, projectTypeKey } as F;
    if (projectTypeGroup) return { ...rest, projectTypeGroup } as F;
    return (projectType ? { ...rest, projectType } : rest) as F;
  }
  const legacy = projectTypeKey
    ? isLegacyProjectType(projectTypeKey)
      ? projectTypeKey
      : (index.get(projectTypeKey)?.legacyType ?? null)
    : projectTypeGroup
      ? null
      : (projectType ?? null);
  return (legacy ? { ...rest, projectType: legacy } : rest) as F;
}

/** The words for the one project-type filter set, or null when none is. */
export function projectTypeFilterLabel(
  filters: ProjectTypeFilter,
  taxonomy: ProjectTypeList,
  index: ReadonlyMap<string, ProjectTypeIndexEntry>,
  lang: Lang,
  t: Translate,
): string | null {
  if (filters.projectTypeKey) {
    return projectTypeDisplay({ typeKey: filters.projectTypeKey }, index, lang, t).label;
  }
  if (filters.projectTypeGroup) {
    const group = taxonomy.groups.find((g) => g.slug === filters.projectTypeGroup);
    return group ? localizedLabel(group.name, lang) : t(PROJECT_TYPE_FALLBACK_COPY);
  }
  if (filters.projectType) return t(legacyProjectTypeCopy(filters.projectType));
  return null;
}

/**
 * The project-type part of a filter set as one comparable string, so a
 * screen can tell when only that part changed (the server's answer about
 * the list switched what is sent) and restart its paging.
 */
export function projectTypeFilterSignature(filters: ProjectTypeFilter): string {
  return [filters.projectType ?? '', filters.projectTypeKey ?? '', filters.projectTypeGroup ?? ''].join('|');
}
