import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';

import { apiConditionalGet } from '../lib/api';
import {
  createProjectTypeStore,
  type ProjectTypeSnapshot,
} from '../lib/project-type-store';
import {
  projectTypeDisplay,
  type ProjectTypeDisplay,
  type ProjectTypeRef,
} from '../lib/project-types';

// =============================================================================
// The app's project-type list (round 4 set 3, contract §3.1) — one store
// over GET /v1/taxonomy/project-types, mirroring the producer account types
// (src/store/producer-account-types.ts). The rules, and what `support`
// means, are in src/lib/project-type-store.ts.
//
//   app start           hydrate inside the splash gate, refresh in the
//                       background — app/_layout.tsx
//   wizard / filters    useProjectTypes({ refreshIfStale: true })
//   labels and tiles    useProjectTypeDisplay()
//   before a save       ensureProjectTypesFresh()
//   after a refusal     refreshProjectTypes()
// =============================================================================

const PROJECT_TYPES_PATH = '/taxonomy/project-types';

const store = createProjectTypeStore({
  storage: AsyncStorage,
  fetchTaxonomy: (etag) => apiConditionalGet(PROJECT_TYPES_PATH, etag),
  onError: (error) => {
    // Never user-facing: the current copy stays and the next check retries.
    if (__DEV__) console.warn('[project-types] keeping the current copy:', error);
  },
});

export type { ProjectTypeSnapshot };

/** Read the copy persisted on this device. Local only; never rejects. */
export function hydrateProjectTypes(): Promise<void> {
  return store.hydrate();
}

/** Revalidate with the server now. Never rejects. */
export function refreshProjectTypes(): Promise<void> {
  return store.refresh();
}

export function getProjectTypes(): ProjectTypeSnapshot {
  return store.getSnapshot();
}

/**
 * The snapshot once the list was checked recently (waiting for a check in
 * flight): what a save reads, so the body matches the server it goes to.
 */
export async function ensureProjectTypesFresh(): Promise<ProjectTypeSnapshot> {
  await store.refreshIfStale();
  return store.getSnapshot();
}

export function useProjectTypes(options: { refreshIfStale?: boolean } = {}): ProjectTypeSnapshot {
  const refreshIfStale = options.refreshIfStale === true;
  useEffect(() => {
    if (refreshIfStale) void store.refreshIfStale();
  }, [refreshIfStale]);
  return useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot);
}

/**
 * A project's type as words and a tile, in the app's language:
 *   const describeType = useProjectTypeDisplay();
 *   const { label, tileType } = describeType(project);   // { typeKey, type }
 */
export function useProjectTypeDisplay(): (ref: ProjectTypeRef) => ProjectTypeDisplay {
  const { t, i18n } = useTranslation();
  const lang: 'en' | 'ar' = i18n.language === 'en' ? 'en' : 'ar';
  const { index } = useProjectTypes();
  return useCallback((ref) => projectTypeDisplay(ref, index, lang, t), [index, lang, t]);
}
