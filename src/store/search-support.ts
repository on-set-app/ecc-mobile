import { useEffect, useSyncExternalStore } from 'react';

import { ApiError } from '../lib/api';
import { seamsOverride, supportFromProbe, type SearchSupport } from '../lib/search-seams';
import { countTalent } from '../lib/talent-client';

// =============================================================================
// Which search the server answers (src/lib/search-seams.ts), probed once per
// app session: GET /v1/talents/count with no filters. Until it answers the
// new filter rows stay hidden; a 404 keeps them hidden (an older server);
// anything else, offline included, shows them. Results never wait on it.
// A count call that later meets a 404 says the same (noteCountRouteMissing).
// =============================================================================

let support: SearchSupport = seamsOverride() ?? 'unknown';
let started = support !== 'unknown';
const listeners = new Set<() => void>();

function set(next: SearchSupport): void {
  if (next === support) return;
  support = next;
  listeners.forEach((listener) => listener());
}

/** Start the probe if it hasn't run this session. */
export function probeSearchSupport(): void {
  if (started) return;
  started = true;
  countTalent({}).then(
    () => set(supportFromProbe({ kind: 'answered', status: 200 })),
    (err: unknown) =>
      set(supportFromProbe(err instanceof ApiError ? { kind: 'answered', status: err.status } : { kind: 'offline' })),
  );
}

/** A count call met a 404: the server is older than the plan. */
export function noteCountRouteMissing(): void {
  if (seamsOverride() === null) set('older');
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};
const getSnapshot = () => support;

/** The server's search support, probing it on first use. */
export function useSearchSupport(): SearchSupport {
  useEffect(() => {
    probeSearchSupport();
  }, []);
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}
