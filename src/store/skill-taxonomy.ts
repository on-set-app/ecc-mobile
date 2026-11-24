import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useSyncExternalStore } from 'react';

import { apiConditionalGet } from '../lib/api';
import {
  createSkillTaxonomyStore,
  type SkillTaxonomySnapshot,
} from '../lib/skill-taxonomy-store';

// =============================================================================
// The app's skills taxonomy (production round 3, decision 4).
// -----------------------------------------------------------------------------
// One store for the whole app over GET /v1/taxonomy/skills — see
// src/lib/skill-taxonomy-store.ts for the rules (seed → persisted copy →
// server; ETag revalidation; invalid payloads and failures keep the copy).
//
//   app start          hydrateSkillTaxonomy() inside the splash gate (local
//                      read only), then refreshSkillTaxonomy() in the
//                      background — app/_layout.tsx
//   a skills screen    useSkillTaxonomy({ refreshIfStale: true }) re-checks
//                      when the copy is older than five minutes
//   everything else    useSkillTaxonomy() — labels re-render on an update
//   non-React code     getSkillTaxonomy()
// =============================================================================

const SKILL_TAXONOMY_PATH = '/taxonomy/skills';

const store = createSkillTaxonomyStore({
  storage: AsyncStorage,
  fetchTaxonomy: (etag) => apiConditionalGet(SKILL_TAXONOMY_PATH, etag),
  onError: (error) => {
    // Never user-facing: the current copy stays and the next start retries.
    if (__DEV__) console.warn('[skill-taxonomy] keeping the current copy:', error);
  },
});

export type { SkillTaxonomySnapshot };

/** Read the copy persisted on this device. Local only; never rejects. */
export function hydrateSkillTaxonomy(): Promise<void> {
  return store.hydrate();
}

/** Revalidate with the server in the background. Never rejects. */
export function refreshSkillTaxonomy(): Promise<void> {
  return store.refresh();
}

/** The current taxonomy and its value index, for non-React callers. */
export function getSkillTaxonomy(): SkillTaxonomySnapshot {
  return store.getSnapshot();
}

/**
 * The current taxonomy and its value index; re-renders when it changes.
 * Pickers pass `refreshIfStale` so opening one re-checks an old copy.
 */
export function useSkillTaxonomy(options: { refreshIfStale?: boolean } = {}): SkillTaxonomySnapshot {
  const refreshIfStale = options.refreshIfStale === true;
  useEffect(() => {
    if (refreshIfStale) void store.refreshIfStale();
  }, [refreshIfStale]);
  return useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot);
}
