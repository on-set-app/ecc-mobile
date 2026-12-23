import AsyncStorage from '@react-native-async-storage/async-storage';

// =============================================================================
// Producer setup store (round 4 set 2; the design's setup flow).
// -----------------------------------------------------------------------------
// The producer's profile is made by the setup form, and the setup ends on
// Account ready (/setup-done). If the app was closed in between, the next
// launch saw a profile and went straight home: the end of the setup was
// skipped.
//
// So one marker, per account: set when the profile is created, cleared by
// "Open ON-SET" on Account ready. While it is set, the root gate
// (app/index.tsx) sends that account to Account ready. A marker an older
// build left on its verification step lands there too: verification is
// offered from Settings and the Projects tab now.
//
// Shaped like ./onboarding (the talent store): app/index.tsx decides during
// render and cannot wait on a promise, so the marker is hydrated for the
// account before its session is published.
// =============================================================================

/** AsyncStorage key of the marker; the account's user id is appended. */
export const PRODUCER_ONBOARDING_PENDING_KEY_PREFIX = 'ecc.onboarding.producer.pending.v1:';
const PENDING_VALUE = '1';

let ownerId: string | null = null;
let pending = false;
let hydrated = false;
let hydrationVersion = 0;
let pendingWrite: Promise<void> = Promise.resolve();

function queueWrite(write: () => Promise<unknown>): void {
  pendingWrite = pendingWrite.then(write).then(() => undefined, () => undefined);
}

/** Read the marker of the authenticated account; null = nobody is signed in. */
export async function hydrateProducerOnboarding(userId: string | null): Promise<void> {
  const version = ++hydrationVersion;
  ownerId = userId;
  pending = false;
  hydrated = false;
  await pendingWrite;
  let restored = false;
  try {
    if (userId) {
      restored = (await AsyncStorage.getItem(PRODUCER_ONBOARDING_PENDING_KEY_PREFIX + userId)) === PENDING_VALUE;
    }
  } catch {
    // A failed read means no marker: the account goes home, as before.
  }
  if (version !== hydrationVersion) return;
  pending = restored;
  hydrated = true;
}

/** Whether the signed-in account has not seen Account ready yet. */
export function isProducerOnboardingPending(): boolean {
  return pending;
}

/** The profile now exists and Account ready has not been seen. */
export function markProducerOnboardingPending(userId: string): void {
  if (!hydrated || userId !== ownerId) return;
  pending = true;
  const key = PRODUCER_ONBOARDING_PENDING_KEY_PREFIX + ownerId;
  queueWrite(() => AsyncStorage.setItem(key, PENDING_VALUE));
}

/** Account ready was left, or the account signed out: nothing to resume. */
export function clearProducerOnboarding(): void {
  pending = false;
  if (ownerId) {
    const key = PRODUCER_ONBOARDING_PENDING_KEY_PREFIX + ownerId;
    queueWrite(() => AsyncStorage.removeItem(key));
  }
}
