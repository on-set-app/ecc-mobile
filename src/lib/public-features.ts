// Relative imports: jest's logic project resolves no path aliases.
import { PUBLIC_FEATURES_OFF, readPublicFeatures, type PublicFeatures } from '../shared/dto/guardian';

// =============================================================================
// The server's public switches (B7: GET /v1/public/features), as one small
// store. Pure, so jest reaches every rule; src/store/public-features.ts
// wires it to the API.
//   * Off until the server says on: before the first answer, on any failure
//     and for an older server without the route or the key. A failure turns
//     a switch that was on back off (the safe side) and is asked again next
//     time.
//   * One answer serves for a minute (the server caches it as long): a
//     refresh inside that minute asks nothing, unless forced (sign-in, or a
//     refusal that says a switch went off).
//   * Only the latest request's answer counts, so a slow answer never
//     overwrites a newer one.
//   * A request with no answer in 8 seconds counts as a failure (off), so
//     a hung connection never leaves a switch on.
// =============================================================================

/** How long one answer serves (the server's Cache-Control max-age). */
export const PUBLIC_FEATURES_MAX_AGE_MS = 60_000;

/** How long one request may take before it counts as a failure. */
export const PUBLIC_FEATURES_TIMEOUT_MS = 8_000;

export interface PublicFeaturesStore {
  getSnapshot(): PublicFeatures;
  subscribe(listener: () => void): () => void;
  /** Ask the server, unless an answer younger than a minute is in hand. Never rejects. */
  refresh(options?: { force?: boolean }): Promise<void>;
  /** A refusal said the guardian switch is off: hide its parts now, ask again next time. */
  markGuardianMinorsOff(): void;
}

export function createPublicFeaturesStore(deps: {
  fetchFeatures: () => Promise<unknown>;
  now?: () => number;
  maxAgeMs?: number;
  timeoutMs?: number;
}): PublicFeaturesStore {
  const now = deps.now ?? Date.now;
  const maxAgeMs = deps.maxAgeMs ?? PUBLIC_FEATURES_MAX_AGE_MS;
  const timeoutMs = deps.timeoutMs ?? PUBLIC_FEATURES_TIMEOUT_MS;
  const listeners = new Set<() => void>();
  let snapshot: PublicFeatures = PUBLIC_FEATURES_OFF;
  let answeredAt: number | null = null;
  let latest = 0;
  let inFlight: Promise<void> | null = null;

  function set(next: PublicFeatures) {
    if (next.guardianMinors === snapshot.guardianMinors) return;
    snapshot = next;
    for (const listener of listeners) listener();
  }

  /** The server's answer, or a rejection once the time is up. */
  function fetchInTime(): Promise<unknown> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error('public features: no answer in time')), timeoutMs);
    });
    let answer: Promise<unknown>;
    try {
      answer = Promise.resolve(deps.fetchFeatures());
    } catch (error) {
      answer = Promise.reject(error);
    }
    return Promise.race([answer, timeout]).finally(() => clearTimeout(timer));
  }

  async function ask(): Promise<void> {
    const request = ++latest;
    try {
      const body = await fetchInTime();
      if (request !== latest) return;
      answeredAt = now();
      set(readPublicFeatures(body));
    } catch {
      if (request !== latest) return;
      answeredAt = null;
      set(PUBLIC_FEATURES_OFF);
    }
  }

  return {
    getSnapshot: () => snapshot,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    refresh(options = {}) {
      if (!options.force) {
        if (inFlight) return inFlight;
        if (answeredAt !== null && now() - answeredAt < maxAgeMs) return Promise.resolve();
      }
      const run = ask().finally(() => {
        if (inFlight === run) inFlight = null;
      });
      inFlight = run;
      return run;
    },
    markGuardianMinorsOff() {
      // Whatever is still on its way answered before the refusal did.
      ++latest;
      answeredAt = null;
      set(PUBLIC_FEATURES_OFF);
    },
  };
}
