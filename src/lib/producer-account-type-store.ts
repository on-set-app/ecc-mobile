import { z } from 'zod';

// Relative imports: jest's logic project resolves no path aliases.
import {
  ProducerAccountGroupValues,
  ProducerEntityTypeValues,
  producerEntityTypeForAccountGroup,
} from '../shared/enums';
import {
  PRODUCER_ACCOUNT_TYPE_TAXONOMY_SEED,
  ProducerAccountTypeViewSchema,
  producerAccountTypeTaxonomyEtag,
  type ProducerAccountGroupView,
  type ProducerAccountTypeTaxonomyView,
  type ProducerAccountTypeView,
} from '../shared/taxonomy/producer-account-types';
import { LocalizedLabelView } from '../shared/taxonomy/skill-taxonomy';

// =============================================================================
// Producer account-type store core (round 4 set 3, contract §3.6/§3.7).
// -----------------------------------------------------------------------------
// The same rules as the skills taxonomy (src/lib/skill-taxonomy-store.ts):
// bundled revision-0 seed → the copy persisted on this device → the server;
// ETag revalidation; an invalid payload, a failed request or a lower
// revision keeps the current copy.
//
// One thing the skills store does not need: whether the server HAS the list.
// A server from before set 3 answers 404, and then sign-up falls back to the
// set-2 wizard (group → profile → verification, `companyType` only — §5.4).
// `support` says what the server last answered:
//   'unknown'      nothing heard yet this run, and no served copy on disk
//   'supported'    it served the list (now, or a persisted earlier copy)
//   'unsupported'  it answered 404 — the list does not exist there
// Any other failure leaves `support` as it was.
//
// Parsing is tolerant per node: a group this build does not know is dropped,
// a malformed type is dropped, an unknown entityType is derived from the
// group, and a missing group is filled in with no types (the server then
// gives it its default type). So a newer server never empties the list.
//
// Dependency-injected so it runs in node; the app's instance is
// src/store/producer-account-types.ts.
// =============================================================================

export const PRODUCER_ACCOUNT_TYPES_STORAGE_KEY = 'ecc.producerAccountTypes.v1';

/** A screen that offers the list re-checks the server when its copy is older than this. */
export const PRODUCER_ACCOUNT_TYPES_MAX_AGE_MS = 5 * 60 * 1000;

const HTTP_NOT_FOUND = 404;

export type ProducerAccountTypeSupport = 'unknown' | 'supported' | 'unsupported';

export interface ProducerAccountTypeSnapshot {
  readonly taxonomy: ProducerAccountTypeTaxonomyView;
  readonly support: ProducerAccountTypeSupport;
}

export type ProducerAccountTypeFetchResult =
  | { readonly status: 'not-modified' }
  | { readonly status: 'ok'; readonly etag: string | null; readonly payload: unknown };

export interface ProducerAccountTypeStorage {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
}

export interface ProducerAccountTypeStoreDeps {
  readonly storage: ProducerAccountTypeStorage;
  /** Conditional GET. Throws on failure; a 404 must carry `status: 404`. */
  readonly fetchTaxonomy: (etag: string | null) => Promise<ProducerAccountTypeFetchResult>;
  readonly now?: () => number;
  readonly onError?: (error: unknown) => void;
}

export interface ProducerAccountTypeStore {
  getSnapshot(): ProducerAccountTypeSnapshot;
  subscribe(listener: () => void): () => void;
  hydrate(): Promise<void>;
  refresh(): Promise<void>;
  refreshIfStale(maxAgeMs?: number): Promise<void>;
}

/** True when a failed request means "this server has no such route". */
export function isNotFoundError(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    (error as { status?: unknown }).status === HTTP_NOT_FOUND
  );
}

const LooseGroup = z.object({
  group: z.string(),
  name: LocalizedLabelView,
  entityType: z.unknown().optional(),
  types: z.array(z.unknown()),
});

const LooseTaxonomy = z.object({
  revision: z.number().int().nonnegative(),
  groups: z.array(z.unknown()),
});

/**
 * The public read as this build takes it (see the header). Null when the
 * payload is not a list at all.
 */
export function parseProducerAccountTypes(payload: unknown): ProducerAccountTypeTaxonomyView | null {
  const outer = LooseTaxonomy.safeParse(payload);
  if (!outer.success) return null;
  const groups: ProducerAccountGroupView[] = [];
  for (const raw of outer.data.groups) {
    const parsed = LooseGroup.safeParse(raw);
    if (!parsed.success) continue;
    const group = ProducerAccountGroupValues.find((g) => g === parsed.data.group);
    if (!group || groups.some((g) => g.group === group)) continue;
    const entityType =
      ProducerEntityTypeValues.find((e) => e === parsed.data.entityType) ??
      producerEntityTypeForAccountGroup(group);
    const types: ProducerAccountTypeView[] = [];
    for (const rawType of parsed.data.types) {
      const type = ProducerAccountTypeViewSchema.safeParse(rawType);
      if (type.success && !types.some((t) => t.key === type.data.key)) types.push(type.data);
    }
    groups.push({ group, name: parsed.data.name, entityType, types });
  }
  for (const seed of PRODUCER_ACCOUNT_TYPE_TAXONOMY_SEED.groups) {
    if (!groups.some((g) => g.group === seed.group)) groups.push({ ...seed, types: [] });
  }
  return { revision: outer.data.revision, groups };
}

const PersistedSchema = z.object({
  etag: z.string().nullable(),
  taxonomy: z.unknown(),
});

export function createProducerAccountTypeStore(
  deps: ProducerAccountTypeStoreDeps,
): ProducerAccountTypeStore {
  const now = deps.now ?? Date.now;
  const reportError = (error: unknown) => deps.onError?.(error);

  let snapshot: ProducerAccountTypeSnapshot = {
    taxonomy: PRODUCER_ACCOUNT_TYPE_TAXONOMY_SEED,
    support: 'unknown',
  };
  let etag: string | null = null;
  let checkedAt: number | null = null;
  let hydration: Promise<void> | null = null;
  let inFlight: Promise<void> | null = null;
  const listeners = new Set<() => void>();

  const set = (next: ProducerAccountTypeSnapshot) => {
    if (next.taxonomy === snapshot.taxonomy && next.support === snapshot.support) return;
    snapshot = next;
    for (const listener of listeners) listener();
  };

  const hydrate = (): Promise<void> => {
    hydration ??= (async () => {
      let raw: string | null = null;
      try {
        raw = await deps.storage.getItem(PRODUCER_ACCOUNT_TYPES_STORAGE_KEY);
      } catch (error) {
        reportError(error);
      }
      if (!raw) return;
      try {
        const persisted = PersistedSchema.safeParse(JSON.parse(raw));
        const taxonomy = persisted.success ? parseProducerAccountTypes(persisted.data.taxonomy) : null;
        if (!persisted.success || !taxonomy) return;
        etag = persisted.data.etag;
        // A copy on disk was served by the server; a later 404 overrides it.
        set({ taxonomy, support: snapshot.support === 'unknown' ? 'supported' : snapshot.support });
      } catch {
        // Unreadable copy: stay on the seed.
      }
    })();
    return hydration;
  };

  const persist = async (record: { etag: string; taxonomy: ProducerAccountTypeTaxonomyView }) => {
    try {
      await deps.storage.setItem(PRODUCER_ACCOUNT_TYPES_STORAGE_KEY, JSON.stringify(record));
    } catch (error) {
      reportError(error);
    }
  };

  const revalidate = async () => {
    await hydrate();
    let result: ProducerAccountTypeFetchResult;
    try {
      result = await deps.fetchTaxonomy(etag);
    } catch (error) {
      if (isNotFoundError(error)) {
        checkedAt = now();
        set({ taxonomy: snapshot.taxonomy, support: 'unsupported' });
        return;
      }
      reportError(error);
      return;
    }
    if (result.status === 'not-modified') {
      checkedAt = now();
      set({ taxonomy: snapshot.taxonomy, support: 'supported' });
      return;
    }
    const parsed = parseProducerAccountTypes(result.payload);
    if (!parsed) {
      reportError(new Error('GET /taxonomy/producer-account-types: not a list; ignored'));
      return;
    }
    if (parsed.revision < snapshot.taxonomy.revision) {
      // The server has the list (so it is supported) but this copy is behind.
      set({ taxonomy: snapshot.taxonomy, support: 'supported' });
      reportError(new Error(`stale producer account types r${parsed.revision}; ignored`));
      return;
    }
    checkedAt = now();
    const nextEtag = result.etag ?? producerAccountTypeTaxonomyEtag(parsed.revision);
    etag = nextEtag;
    set({ taxonomy: parsed, support: 'supported' });
    await persist({ etag: nextEtag, taxonomy: parsed });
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
    refreshIfStale: (maxAgeMs = PRODUCER_ACCOUNT_TYPES_MAX_AGE_MS) => {
      if (checkedAt !== null && now() - checkedAt < maxAgeMs) return Promise.resolve();
      return refresh();
    },
  };
}
