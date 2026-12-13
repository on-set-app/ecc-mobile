import AsyncStorage from '@react-native-async-storage/async-storage';

// =============================================================================
// Producer onboarding store (round 4 set 2).
// -----------------------------------------------------------------------------
// The producer's profile is created at the end of step 2 of the wizard; step
// 3 is the verification landing ("Start verification" / "Later"), and both
// ways out go to Create project. If the app was closed on step 3, the next
// launch saw a profile and went straight home: the landing was skipped.
//
// So one marker, per account: set when the profile is created, cleared on
// Start / Later. While it is set, the root gate (app/index.tsx) sends that
// account back to the wizard, which opens on the verification step.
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

/** Whether the signed-in account still owes the wizard its last step. */
export function isProducerOnboardingPending(): boolean {
  return pending;
}

/** The profile now exists and the verification step has not been answered. */
export function markProducerOnboardingPending(userId: string): void {
  if (!hydrated || userId !== ownerId) return;
  pending = true;
  const key = PRODUCER_ONBOARDING_PENDING_KEY_PREFIX + ownerId;
  queueWrite(() => AsyncStorage.setItem(key, PENDING_VALUE));
}

/** Start / Later was pressed, or the account signed out: nothing to resume. */
export function clearProducerOnboarding(): void {
  pending = false;
  if (ownerId) {
    const key = PRODUCER_ONBOARDING_PENDING_KEY_PREFIX + ownerId;
    queueWrite(() => AsyncStorage.removeItem(key));
  }
}
