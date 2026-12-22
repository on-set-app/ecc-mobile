import { useSyncExternalStore } from 'react';

import { apiRequest } from '../lib/api';
import { createPublicFeaturesStore } from '../lib/public-features';

// =============================================================================
// The server's public switches (B7), read from GET /v1/public/features with
// no session. The rules are in src/lib/public-features.ts.
//
//   app start            refreshPublicFeatures()             — app/_layout.tsx
//   sign-in              refreshPublicFeatures()             — app/_layout.tsx
//   a refusal saying the guardian switch is off
//                        markGuardianMinorsOff(), then a forced refresh
//   screens              useGuardianMinors()
//
// The guardian switch stays off until a safety and legal check, so every
// guardian part of the app is hidden unless this says on.
// =============================================================================

const PUBLIC_FEATURES_PATH = '/public/features';

const store = createPublicFeaturesStore({
  fetchFeatures: () => apiRequest<unknown>(PUBLIC_FEATURES_PATH, { anonymous: true }),
});

/** Ask the server (at most once a minute unless forced). Never rejects. */
export function refreshPublicFeatures(options?: { force?: boolean }): Promise<void> {
  return store.refresh(options);
}

/** The server answered 403 ACCOUNT_TYPE_UNAVAILABLE: hide the guardian parts now. */
export function markGuardianMinorsOff(): void {
  store.markGuardianMinorsOff();
}

/** The guardian-managed minors switch, outside React. */
export function getGuardianMinors(): boolean {
  return store.getSnapshot().guardianMinors;
}

/** The guardian-managed minors switch; false until the server says on. */
export function useGuardianMinors(): boolean {
  const snapshot = useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot);
  return snapshot.guardianMinors;
}
