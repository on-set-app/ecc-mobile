import AsyncStorage from '@react-native-async-storage/async-storage';

// =============================================================================
// "Verify your email" after a password sign-up (B1).
// -----------------------------------------------------------------------------
// The server refuses an unverified account nothing in this release, so the
// app asks once: right after a password sign-up made on this device, once
// the account type is chosen (src/lib/post-auth.ts, signedInStep). Verifying
// or "Skip for now" ends the offer; so does signing out. Kept on the device
// (not only in memory) so closing the app on the account-type step still
// brings the step back; keyed by the account so another account signing in
// here is never asked.
//
// Hydrated once at start-up, read synchronously by the root gate.
// =============================================================================

export const EMAIL_VERIFY_OFFER_KEY = 'ecc.emailVerifyOffer.v1';

/** The two storage calls this needs (and removeItem); AsyncStorage fits. */
export interface OfferStorage {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
}

let offeredTo: string | null = null;

/** Load the stored offer once, before the gate first renders. */
export async function hydrateEmailVerifyOffer(storage: OfferStorage = AsyncStorage): Promise<void> {
  try {
    const stored = await storage.getItem(EMAIL_VERIFY_OFFER_KEY);
    // An offer made while this ran stays.
    offeredTo = offeredTo ?? (stored && stored.length > 0 ? stored : null);
  } catch {
    // Unreadable: no offer. The person can still verify later.
  }
}

/** A password sign-up on this device just made this account. */
export async function offerEmailVerify(userId: string, storage: OfferStorage = AsyncStorage): Promise<void> {
  offeredTo = userId;
  try {
    await storage.setItem(EMAIL_VERIFY_OFFER_KEY, userId);
  } catch {
    // Best-effort: the offer holds for this run.
  }
}

/** Verified, skipped, or signed out: never asked again for this account. */
export async function clearEmailVerifyOffer(storage: OfferStorage = AsyncStorage): Promise<void> {
  offeredTo = null;
  try {
    await storage.removeItem(EMAIL_VERIFY_OFFER_KEY);
  } catch {
    // Best-effort; the in-memory flag is what the gate reads.
  }
}

/** The offer stands for this account. */
export function isEmailVerifyOffered(userId: string): boolean {
  return offeredTo !== null && offeredTo === userId;
}

export function resetEmailVerifyOfferForTests(): void {
  offeredTo = null;
}
