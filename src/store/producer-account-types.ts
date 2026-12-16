import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useSyncExternalStore } from 'react';

import { apiConditionalGet } from '../lib/api';
import {
  createProducerAccountTypeStore,
  type ProducerAccountTypeSnapshot,
} from '../lib/producer-account-type-store';

// =============================================================================
// The app's producer account-type list (round 4 set 3, contract §3.6) — one
// store over GET /v1/taxonomy/producer-account-types, mirroring the skills
// taxonomy (src/store/skill-taxonomy.ts). The rules, and what `support`
// means, are in src/lib/producer-account-type-store.ts.
//
//   app start           hydrate inside the splash gate, refresh in the
//                       background — app/_layout.tsx
//   sign-up / Edit      useProducerAccountTypes({ refreshIfStale: true })
//   labels elsewhere    useProducerAccountTypes()
//   before a decision   ensureProducerAccountTypesChecked()
//   before the create   ensureProducerAccountTypesFresh()
// =============================================================================

const PRODUCER_ACCOUNT_TYPES_PATH = '/taxonomy/producer-account-types';

const store = createProducerAccountTypeStore({
  storage: AsyncStorage,
  fetchTaxonomy: (etag) => apiConditionalGet(PRODUCER_ACCOUNT_TYPES_PATH, etag),
  onError: (error) => {
    // Never user-facing: the current copy stays and the next check retries.
    if (__DEV__) console.warn('[producer-account-types] keeping the current copy:', error);
  },
});

export type { ProducerAccountTypeSnapshot };

/** Read the copy persisted on this device. Local only; never rejects. */
export function hydrateProducerAccountTypes(): Promise<void> {
  return store.hydrate();
}

/** Revalidate with the server in the background. Never rejects. */
export function refreshProducerAccountTypes(): Promise<void> {
  return store.refresh();
}

export function getProducerAccountTypes(): ProducerAccountTypeSnapshot {
  return store.getSnapshot();
}

/**
 * The snapshot once the server has been asked at least once (or the ask
 * failed): what a decision between the set-3 and set-2 forms waits for.
 */
export async function ensureProducerAccountTypesChecked(): Promise<ProducerAccountTypeSnapshot> {
  if (store.getSnapshot().support === 'unknown') await store.refresh();
  return store.getSnapshot();
}

/**
 * The snapshot once the list was checked recently (waiting for a check in
 * flight): what the create reads, so a 404 that came after the group step
 * still switches it to the set-2 body.
 */
export async function ensureProducerAccountTypesFresh(): Promise<ProducerAccountTypeSnapshot> {
  await store.refreshIfStale();
  return store.getSnapshot();
}

export function useProducerAccountTypes(
  options: { refreshIfStale?: boolean } = {},
): ProducerAccountTypeSnapshot {
  const refreshIfStale = options.refreshIfStale === true;
  useEffect(() => {
    if (refreshIfStale) void store.refreshIfStale();
  }, [refreshIfStale]);
  return useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot);
}
