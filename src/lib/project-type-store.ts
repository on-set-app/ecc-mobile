import { z } from 'zod';

// Relative imports: jest's logic project resolves no path aliases.
import { ProjectTypeValues, type ProjectType } from '../shared/enums';
import {
  PROJECT_TYPE_TAXONOMY_SEED,
  projectTypeTaxonomyEtag,
} from '../shared/taxonomy/project-types';
import { LocalizedLabelView } from '../shared/taxonomy/skill-taxonomy';

import { isNotFoundError } from './producer-account-type-store';

// =============================================================================
// Project-type store core (round 4 set 3, contract §3.1/§3.7).
// -----------------------------------------------------------------------------
// The same rules as the skills taxonomy (src/lib/skill-taxonomy-store.ts):
// bundled revision-0 seed → the copy persisted on this device → the server;
// ETag revalidation; an invalid payload, a failed request or a lower
// revision keeps the current copy.
//
// Like the producer account types (src/lib/producer-account-type-store.ts)
// it also records whether the server HAS the list. A server from before set
// 3 answers 404; then the project wizard offers the 8 old types and sends
// `type`, and the filters send the old `projectType` (§3.7).
//   'unknown'      nothing heard yet this run, and no served copy on disk
//   'supported'    it served the list (now, or a persisted earlier copy)
//   'unsupported'  it answered 404 — the list does not exist there
// Any other failure leaves `support` as it was.
//
// Parsing is tolerant per node, so a newer server never empties the list:
// a malformed group or type is dropped, a repeated key keeps its first
// place, a `legacyType` this build does not know reads as null (the type is
// still offered and labelled; its tile falls back to the Drama tint).
//
// A list with no type left to pick (none, or all archived) is not a list a
// producer can use: it is reported and ignored, never applied or saved.
//
// The skills lesson (e474f3d): a copy saved by one build must not hide data
// a newer build needs. So the device keeps the payload AS SERVED, not this
// build's reading of it — a newer build re-reads everything the server sent
// — and the record carries a `shape`. A record of another shape (another
// build's format) is applied as a stand-in, but its ETag is not trusted: the
// first refresh asks without If-None-Match and gets a full 200.
//
// Dependency-injected so it runs in node; the app's instance is
// src/store/project-types.ts.
// =============================================================================

/** The first build to cache the list; bump with the record's format. */
export const PROJECT_TYPES_STORAGE_KEY = 'ecc.projectTypes.v1';
/** The persisted record's format under that key. */
export const PROJECT_TYPES_RECORD_SHAPE = 1;

/** A screen that offers the list re-checks the server when its copy is older than this. */
export const PROJECT_TYPES_MAX_AGE_MS = 5 * 60 * 1000;

export type ProjectTypeSupport = 'unknown' | 'supported' | 'unsupported';

/** One type as this build holds it: the contract's, with a tolerant legacyType. */
export interface ProjectTypeEntry {
  readonly id: string;
  readonly key: string;
  readonly label: LocalizedLabelView;
  readonly archived: boolean;
  /** Null when the server sent a value this build does not know. */
  readonly legacyType: ProjectType | null;
}

export interface ProjectTypeGroupEntry {
  readonly id: string;
  readonly slug: string;
  readonly name: LocalizedLabelView;
  readonly archived: boolean;
  readonly types: readonly ProjectTypeEntry[];
}

export interface ProjectTypeList {
  readonly revision: number;
  readonly groups: readonly ProjectTypeGroupEntry[];
}

/** A key's entry with where it sits. `archived` is true when its group is. */
export interface ProjectTypeIndexEntry extends ProjectTypeEntry {
  readonly groupSlug: string;
}

export interface ProjectTypeSnapshot {
  readonly taxonomy: ProjectTypeList;
  /** key → entry, archived ones included (a stored key still renders). */
  readonly index: ReadonlyMap<string, ProjectTypeIndexEntry>;
  readonly support: ProjectTypeSupport;
}

export type ProjectTypeFetchResult =
  | { readonly status: 'not-modified' }
  | { readonly status: 'ok'; readonly etag: string | null; readonly payload: unknown };

export interface ProjectTypeStorage {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
}

export interface ProjectTypeStoreDeps {
  readonly storage: ProjectTypeStorage;
  /** Conditional GET. Throws on failure; a 404 must carry `status: 404`. */
  readonly fetchTaxonomy: (etag: string | null) => Promise<ProjectTypeFetchResult>;
  readonly now?: () => number;
  readonly onError?: (error: unknown) => void;
}

export interface ProjectTypeStore {
  getSnapshot(): ProjectTypeSnapshot;
  subscribe(listener: () => void): () => void;
  hydrate(): Promise<void>;
  refresh(): Promise<void>;
  refreshIfStale(maxAgeMs?: number): Promise<void>;
}

const LooseType = z.object({
  id: z.string(),
  key: z.string().min(1),
  label: LocalizedLabelView,
  archived: z.boolean(),
  legacyType: z.enum(ProjectTypeValues).nullable().catch(null),
});

const LooseGroup = z.object({
  id: z.string(),
  slug: z.string().min(1),
  name: LocalizedLabelView,
  archived: z.boolean(),
  types: z.array(z.unknown()),
});

const LooseTaxonomy = z.object({
  revision: z.number().int().nonnegative(),
  groups: z.array(z.unknown()),
});

/** The public read as this build takes it (see the header). Null when it is not a list at all. */
export function parseProjectTypes(payload: unknown): ProjectTypeList | null {
  const outer = LooseTaxonomy.safeParse(payload);
  if (!outer.success) return null;
  const groups: ProjectTypeGroupEntry[] = [];
  const seenKeys = new Set<string>();
  for (const raw of outer.data.groups) {
    const parsed = LooseGroup.safeParse(raw);
    if (!parsed.success || groups.some((g) => g.slug === parsed.data.slug)) continue;
    const types: ProjectTypeEntry[] = [];
    for (const rawType of parsed.data.types) {
      const type = LooseType.safeParse(rawType);
      if (!type.success || seenKeys.has(type.data.key)) continue;
      seenKeys.add(type.data.key);
      types.push(type.data);
    }
    groups.push({ ...parsed.data, types });
  }
  return { revision: outer.data.revision, groups };
}

/** True when at least one type can be picked (neither it nor its group archived). */
export function hasUsableProjectType(taxonomy: ProjectTypeList): boolean {
  return taxonomy.groups.some((group) => !group.archived && group.types.some((type) => !type.archived));
}

export function buildProjectTypeIndex(
  taxonomy: ProjectTypeList,
): ReadonlyMap<string, ProjectTypeIndexEntry> {
  const index = new Map<string, ProjectTypeIndexEntry>();
  for (const group of taxonomy.groups) {
    for (const type of group.types) {
      if (index.has(type.key)) continue;
      index.set(type.key, {
        ...type,
        archived: type.archived || group.archived,
        groupSlug: group.slug,
      });
    }
  }
  return index;
}

function snapshotOf(taxonomy: ProjectTypeList, support: ProjectTypeSupport): ProjectTypeSnapshot {
  return { taxonomy, index: buildProjectTypeIndex(taxonomy), support };
}

/** What goes to disk: the payload as served, its ETag, and the record's format. */
interface PersistedRecord {
  readonly shape: number;
  readonly etag: string;
  readonly payload: unknown;
}

const LoosePersisted = z.object({
  shape: z.number().optional(),
  etag: z.string().nullable().optional(),
  /** Shape 1. */
  payload: z.unknown().optional(),
  /** What a record of another format might hold instead (a parsed copy). */
  taxonomy: z.unknown().optional(),
});

interface ReadCopy {
  readonly taxonomy: ProjectTypeList;
  /** Null unless the record is this build's shape. */
  readonly etag: string | null;
}

/** A persisted record → the copy to apply. Null when there is nothing usable. */
export function readPersistedProjectTypes(raw: string | null): ReadCopy | null {
  if (!raw) return null;
  try {
    const record = LoosePersisted.safeParse(JSON.parse(raw));
    if (!record.success) return null;
    const ownShape = record.data.shape === PROJECT_TYPES_RECORD_SHAPE;
    const taxonomy = parseProjectTypes(ownShape ? record.data.payload : (record.data.payload ?? record.data.taxonomy));
    if (!taxonomy || !hasUsableProjectType(taxonomy)) return null;
    return { taxonomy, etag: ownShape ? (record.data.etag ?? null) : null };
  } catch {
    return null;
  }
}

export function createProjectTypeStore(deps: ProjectTypeStoreDeps): ProjectTypeStore {
  const now = deps.now ?? Date.now;
  const reportError = (error: unknown) => deps.onError?.(error);

  let snapshot = snapshotOf(PROJECT_TYPE_TAXONOMY_SEED, 'unknown');
  // The seed (revision 0) is never served, so it has no ETag to revalidate.
  let etag: string | null = null;
  let checkedAt: number | null = null;
  let hydration: Promise<void> | null = null;
  let inFlight: Promise<void> | null = null;
  const listeners = new Set<() => void>();

  const set = (taxonomy: ProjectTypeList, support: ProjectTypeSupport) => {
    if (taxonomy === snapshot.taxonomy && support === snapshot.support) return;
    snapshot =
      taxonomy === snapshot.taxonomy
        ? { ...snapshot, support }
        : snapshotOf(taxonomy, support);
    for (const listener of listeners) listener();
  };

  const hydrate = (): Promise<void> => {
    hydration ??= (async () => {
      let raw: string | null = null;
      try {
        raw = await deps.storage.getItem(PROJECT_TYPES_STORAGE_KEY);
      } catch (error) {
        reportError(error);
      }
      const copy = readPersistedProjectTypes(raw);
      if (!copy) return;
      etag = copy.etag;
      // A copy on disk was served by the server; a later 404 overrides it.
      set(copy.taxonomy, snapshot.support === 'unknown' ? 'supported' : snapshot.support);
    })();
    return hydration;
  };

  const persist = async (record: PersistedRecord) => {
    try {
      await deps.storage.setItem(PROJECT_TYPES_STORAGE_KEY, JSON.stringify(record));
    } catch (error) {
      reportError(error);
    }
  };

  const revalidate = async () => {
    await hydrate();
    let result: ProjectTypeFetchResult;
    try {
      result = await deps.fetchTaxonomy(etag);
    } catch (error) {
      if (isNotFoundError(error)) {
        checkedAt = now();
        set(snapshot.taxonomy, 'unsupported');
        return;
      }
      reportError(error);
      return;
    }
    if (result.status === 'not-modified') {
      checkedAt = now();
      set(snapshot.taxonomy, 'supported');
      return;
    }
    const parsed = parseProjectTypes(result.payload);
    if (!parsed || !hasUsableProjectType(parsed)) {
      reportError(new Error('GET /taxonomy/project-types: no type to pick; ignored'));
      return;
    }
    if (parsed.revision < snapshot.taxonomy.revision) {
      // The server has the list (so it is supported) but this copy is behind
      // (a lagging replica, an intermediary cache). Keep the newer copy, and
      // count it as a check so every mount and save does not ask again. The
      // cost, as in the skills store: if the server's revision counter were
      // ever reset, devices keep their copy until the new count passes it.
      checkedAt = now();
      set(snapshot.taxonomy, 'supported');
      reportError(new Error(`stale project types r${parsed.revision}; ignored`));
      return;
    }
    checkedAt = now();
    const nextEtag = result.etag ?? projectTypeTaxonomyEtag(parsed.revision);
    etag = nextEtag;
    set(parsed, 'supported');
    await persist({ shape: PROJECT_TYPES_RECORD_SHAPE, etag: nextEtag, payload: result.payload });
  };

  const refresh = (): Promise<void> => {
    inFlight ??= revalidate().finally(() => {
      inFlight = null;
    });
    return inFlight;
  };

  return {
    getSnapshot: () => snapshot,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    hydrate,
    refresh,
    refreshIfStale: (maxAgeMs = PROJECT_TYPES_MAX_AGE_MS) => {
      if (checkedAt !== null && now() - checkedAt < maxAgeMs) return Promise.resolve();
      return refresh();
    },
  };
}
