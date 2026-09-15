import { EgyptGovernorates, type EgyptGovernorate } from '../shared/taxonomy/egypt';

// =============================================================================
// Governorate helpers.
// -----------------------------------------------------------------------------
// `src/shared/taxonomy/egypt.ts` is a byte-for-byte mirror of the backend's
// copy, so client-only helpers live here rather than drifting it.
//
// Every write and filter sends the taxonomy KEY. A value coming back from the
// API is still only a string as far as the DTOs are concerned — rows predate
// the enum, and a hand-written or older client could have stored anything —
// so anything that has to render or re-submit one narrows it first.
// =============================================================================

const GOVERNORATE_KEYS: ReadonlySet<string> = new Set<string>(EgyptGovernorates);

export function isEgyptGovernorate(value: unknown): value is EgyptGovernorate {
  return typeof value === 'string' && GOVERNORATE_KEYS.has(value);
}
