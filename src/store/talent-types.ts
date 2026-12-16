import { useSyncExternalStore } from 'react';

import { talentTypesServerOf, type TalentTypesServer } from '../lib/talent-types';

// =============================================================================
// Which talent types the server knows (round 4 set 3, SET3-CONTRACT §1.4).
// -----------------------------------------------------------------------------
// Learnt from the owner's own profile read (GET/PATCH /talents/me): with
// `pendingPrompts` it is a set-3 server, without it an older one, where the
// talent-side pickers fall back to the old five types. In memory only: the
// next launch learns it again from the first profile read, and until then
// the app assumes set 3. Only a talent's own profile read sets it, so
// sign-up and producer screens never fall back: they rely on the backend
// deploying set 3 first (see TalentTypesServer in src/lib/talent-types).
// =============================================================================

let server: TalentTypesServer = 'unknown';
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot(): TalentTypesServer {
  return server;
}

/** Record what an own-profile response says about the server. */
export function noteOwnTalentProfile(profile: { readonly pendingPrompts?: unknown }): void {
  const next = talentTypesServerOf(profile);
  if (next === server) return;
  server = next;
  for (const listener of listeners) listener();
}

export function getTalentTypesServer(): TalentTypesServer {
  return server;
}

export function useTalentTypesServer(): TalentTypesServer {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}
