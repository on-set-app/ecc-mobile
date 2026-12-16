import { z } from 'zod';

// Relative imports: jest's logic project resolves no path aliases.
import {
  buildSkillIndex,
  SKILL_TAXONOMY_SEED,
  SkillGroupAudienceValues,
  SkillGroupView,
  SkillLevelScaleValues,
  SkillLevelScaleView,
  SkillSectionView,
  skillTaxonomyEtag,
  SkillTaxonomyView,
  type SkillIndexEntry,
} from '../shared/taxonomy/skill-taxonomy';

import { skillLevelLadders, type SkillLevelLadders } from './skill-levels';

// =============================================================================
// Skill taxonomy store core (production round 3, decision 4).
// -----------------------------------------------------------------------------
// The skills taxonomy is admin-managed data served by GET /v1/taxonomy/skills.
// Every picker and every label reads it from here. The rules:
//
//   1. Something is always there. The store starts on the bundled revision-0
//      seed, swaps in the last copy persisted on this device when hydrate()
//      reads it, then whatever the server sends. Nothing waits on the network.
//   2. Revalidate, don't re-download. A refresh sends the copy's ETag as
//      If-None-Match; 304 keeps the copy as it is.
//   3. The server is checked, not trusted blindly. A payload that fails
//      the (tolerant) view is ignored, and so is a failed request: the
//      current copy stays and the error goes to `onError` (dev logging only).
//   4. A refresh waits for hydration, so a slow storage read can never
//      overwrite a newer network copy, and the persisted ETag is the one sent.
//   5. Never go backwards. A valid copy with a lower revision than the one
//      held (a lagging replica, an intermediary cache) is ignored and not
//      persisted. The cost: if the server's revision counter were ever
//      reset, devices keep their copy until the new count passes it.
//   6. Survive a newer server. The shared contract is strict, but an
//      installed build reads it tolerantly (TolerantSkillTaxonomyView), so a
//      level scale or audience added later degrades instead of failing every
//      payload forever.
//   7. Old and new servers both work (round 4 set 3, B2). `levelScales` is
//      optional: a pre-set-3 server omits it and the bundled ladders apply.
//      A scale this build does not know, or a malformed entry, is dropped
//      from it; a malformed `levelScales` as a whole is ignored. Neither
//      fails the payload.
//
// This file is the dependency-injected core so it can be tested in node; the
// app's instance (AsyncStorage + the API client + the React hook) lives in
// src/store/skill-taxonomy.ts.
// =============================================================================

/**
 * v2 since round 4 set 3 (B2). A build before it saved its copy under v1
 * already degraded: BACKGROUND/LICENCE section scales read as null and
 * `levelScales` stripped. Revalidating that copy's ETag gets a 304, which
 * would keep the reduced copy for good. So a v2 copy is trusted with its
 * ETag; a v1 copy is only a stand-in (applied for offline use, ETag
 * dropped) until the first refresh brings a full 200 and writes v2.
 */
export const SKILL_TAXONOMY_STORAGE_KEY = 'ecc.skillTaxonomy.v2';
/** Written by builds before round 4 set 3; read once as a stand-in, never written. */
export const LEGACY_SKILL_TAXONOMY_STORAGE_KEY = 'ecc.skillTaxonomy.v1';

/** A skills screen re-checks the server when its copy is older than this. */
export const SKILL_TAXONOMY_MAX_AGE_MS = 5 * 60 * 1000;

export interface SkillTaxonomySnapshot {
  readonly taxonomy: SkillTaxonomyView;
  /** value → entry across every node, archived ones included. */
  readonly index: ReadonlyMap<string, SkillIndexEntry>;
  /** Every scale's levels: the server's `levelScales`, else the bundled ones. */
  readonly levels: SkillLevelLadders;
}

export type SkillTaxonomyFetchResult =
  | { readonly status: 'not-modified' }
  | { readonly status: 'ok'; readonly etag: string | null; readonly payload: unknown };

export interface SkillTaxonomyStorage {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
}

export interface SkillTaxonomyStoreDeps {
  readonly storage: SkillTaxonomyStorage;
  /** Conditional GET of the taxonomy. Throws on network or HTTP failure. */
  readonly fetchTaxonomy: (etag: string | null) => Promise<SkillTaxonomyFetchResult>;
  readonly now?: () => number;
  /** Refresh/persistence failures. The store has already recovered. */
  readonly onError?: (error: unknown) => void;
}

export interface SkillTaxonomyStore {
  getSnapshot(): SkillTaxonomySnapshot;
  subscribe(listener: () => void): () => void;
  /** Read the persisted copy once; later calls return the same promise. Never rejects. */
  hydrate(): Promise<void>;
  /** Revalidate with the server now (coalesced with one in flight). Never rejects. */
  refresh(): Promise<void>;
  /** refresh() unless the last successful check is younger than `maxAgeMs`. */
  refreshIfStale(maxAgeMs?: number): Promise<void>;
}

/**
 * The public read as this build parses it. Values a newer server may add
 * degrade instead of failing the payload:
 *   unknown level scale → null   (the section offers no level; a save
 *                                 leaves stored levels out —
 *                                 skillPicksForSave)
 *   unknown audience    → 'ALL'  (no kid accounts exist yet)
 *   unknown group icon  → kept   (SkillGroupIcon keeps its slot empty)
 *   levelScales         → entries on an unknown scale or malformed are
 *                         dropped; a malformed list reads as absent
 *                         (bundled ladders)
 * Anything else that does not fit the contract still rejects the payload.
 */
const TolerantLevelScales = z
  .preprocess(
    (raw) =>
      Array.isArray(raw)
        ? raw.filter((entry) => SkillLevelScaleView.safeParse(entry).success)
        : raw,
    z.array(SkillLevelScaleView),
  )
  .optional()
  .catch(undefined);

export const TolerantSkillTaxonomyView = SkillTaxonomyView.extend({
  levelScales: TolerantLevelScales,
  groups: z.array(
    SkillGroupView.extend({
      audience: z.enum(SkillGroupAudienceValues).catch('ALL'),
      sections: z.array(
        SkillSectionView.extend({
          levels: z.enum(SkillLevelScaleValues).nullable().catch(null),
        }),
      ),
    }),
  ),
});

/** What goes to disk: the copy and the ETag it was served with. */
const PersistedSkillTaxonomySchema = z.object({
  etag: z.string().nullable(),
  taxonomy: TolerantSkillTaxonomyView,
});
type PersistedSkillTaxonomy = z.infer<typeof PersistedSkillTaxonomySchema>;

export class InvalidSkillTaxonomyPayloadError extends Error {
  constructor() {
    super('GET /taxonomy/skills returned a payload that is not a SkillTaxonomyView; ignored');
    this.name = 'InvalidSkillTaxonomyPayloadError';
  }
}

export class StaleSkillTaxonomyRevisionError extends Error {
  constructor(
    readonly served: number,
    readonly held: number,
  ) {
    super(`GET /taxonomy/skills served revision ${served}, older than the held ${held}; ignored`);
    this.name = 'StaleSkillTaxonomyRevisionError';
  }
}

export function snapshotOf(taxonomy: SkillTaxonomyView): SkillTaxonomySnapshot {
  return {
    taxonomy,
    index: buildSkillIndex(taxonomy),
    levels: skillLevelLadders(taxonomy.levelScales),
  };
}

function parsePersisted(raw: string | null): PersistedSkillTaxonomy | null {
  if (!raw) return null;
  try {
    const parsed = PersistedSkillTaxonomySchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export function createSkillTaxonomyStore(deps: SkillTaxonomyStoreDeps): SkillTaxonomyStore {
  const now = deps.now ?? Date.now;
  const reportError = (error: unknown) => deps.onError?.(error);

  let snapshot = snapshotOf(SKILL_TAXONOMY_SEED);
  // The seed (revision 0) is never served, so it has no ETag to revalidate.
  let etag: string | null = null;
  /** When the server last confirmed or replaced the copy (ms). */
  let checkedAt: number | null = null;
  let hydration: Promise<void> | null = null;
  let inFlight: Promise<void> | null = null;
  const listeners = new Set<() => void>();

  const apply = (taxonomy: SkillTaxonomyView, nextEtag: string | null) => {
    snapshot = snapshotOf(taxonomy);
    etag = nextEtag;
    for (const listener of listeners) listener();
  };

  const read = async (key: string): Promise<PersistedSkillTaxonomy | null> => {
    try {
      return parsePersisted(await deps.storage.getItem(key));
    } catch (error) {
      reportError(error);
      return null;
    }
  };

  const hydrate = (): Promise<void> => {
    hydration ??= (async () => {
      const current = await read(SKILL_TAXONOMY_STORAGE_KEY);
      if (current) {
        apply(current.taxonomy, current.etag);
        return;
      }
      // An older build's copy: show it, but never revalidate its ETag.
      const legacy = await read(LEGACY_SKILL_TAXONOMY_STORAGE_KEY);
      if (legacy) apply(legacy.taxonomy, null);
    })();
    return hydration;
  };

  const persist = async (record: PersistedSkillTaxonomy) => {
    try {
      await deps.storage.setItem(SKILL_TAXONOMY_STORAGE_KEY, JSON.stringify(record));
    } catch (error) {
      // The in-memory copy is applied; the next start just revalidates again.
      reportError(error);
    }
  };

  const revalidate = async () => {
    await hydrate();
    let result: SkillTaxonomyFetchResult;
    try {
      result = await deps.fetchTaxonomy(etag);
    } catch (error) {
      reportError(error);
      return;
    }
    if (result.status === 'not-modified') {
      checkedAt = now();
      return;
    }
    const parsed = TolerantSkillTaxonomyView.safeParse(result.payload);
    if (!parsed.success) {
      reportError(new InvalidSkillTaxonomyPayloadError());
      return;
    }
    const held = snapshot.taxonomy.revision;
    if (parsed.data.revision < held) {
      // Not a successful check either: the next skills screen asks again.
      reportError(new StaleSkillTaxonomyRevisionError(parsed.data.revision, held));
      return;
    }
    checkedAt = now();
    const nextEtag = result.etag ?? skillTaxonomyEtag(parsed.data.revision);
    apply(parsed.data, nextEtag);
    await persist({ etag: nextEtag, taxonomy: parsed.data });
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
    refreshIfStale: (maxAgeMs = SKILL_TAXONOMY_MAX_AGE_MS) => {
      if (checkedAt !== null && now() - checkedAt < maxAgeMs) return Promise.resolve();
      return refresh();
    },
  };
}
