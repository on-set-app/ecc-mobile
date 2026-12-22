import AsyncStorage from '@react-native-async-storage/async-storage';

import { inviteCodeFromText, isPlausibleReferralCode } from '../lib/referral-signup';
import type { SeatsSeen } from '../lib/referral-invite';

// =============================================================================
// Talent referral program — what the device keeps (docs/referral/CONTRACT.md).
// -----------------------------------------------------------------------------
//   * The code from an invite link opened while signed out, normalised, with
//     when it was kept. It pre-fills the Referral code field for 30 days and
//     is cleared once the account type is chosen (auth-client.ts
//     chooseAccountType) or a session arrives with it confirmed.
//   * The seats the Invite friends screen last showed, per account, for the
//     "seat earned" moment.
// Storage failures degrade to "nothing kept": both are conveniences.
// =============================================================================

export const PENDING_INVITE_STORAGE_KEY = 'ecc.referral.pendingInvite.v1';
export const REFERRAL_SEATS_SEEN_STORAGE_KEY = 'ecc.referral.seatsSeen.v1';

/** An invite link's code pre-fills the field for this long after it was opened. */
export const PENDING_INVITE_TTL_MS = 30 * 24 * 60 * 60 * 1000;

interface StoredPendingInvite {
  code: string;
  savedAt: number;
}

export async function setPendingInvite(raw: string): Promise<void> {
  const code = inviteCodeFromText(raw);
  if (!isPlausibleReferralCode(code)) return;
  const stored: StoredPendingInvite = { code, savedAt: Date.now() };
  try {
    await AsyncStorage.setItem(PENDING_INVITE_STORAGE_KEY, JSON.stringify(stored));
  } catch {
    /* best-effort */
  }
}

/** The kept code while it is fresh; anything else (old, undated, garbage) is null. */
function freshPendingInvite(raw: string | null, now: number): string | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as Partial<StoredPendingInvite> | null;
    if (typeof value?.code !== 'string' || typeof value.savedAt !== 'number') return null;
    const age = now - value.savedAt;
    if (age < 0 || age >= PENDING_INVITE_TTL_MS) return null;
    return isPlausibleReferralCode(value.code) ? value.code : null;
  } catch {
    return null;
  }
}

export async function getPendingInvite(): Promise<string | null> {
  try {
    const raw = await AsyncStorage.getItem(PENDING_INVITE_STORAGE_KEY);
    const code = freshPendingInvite(raw, Date.now());
    if (raw && !code) await clearPendingInvite();
    return code;
  } catch {
    return null;
  }
}

export async function clearPendingInvite(): Promise<void> {
  try {
    await AsyncStorage.removeItem(PENDING_INVITE_STORAGE_KEY);
  } catch {
    /* best-effort */
  }
}

function parseSeatsSeen(raw: string | null): SeatsSeen | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as Partial<SeatsSeen>;
    if (typeof value.userId !== 'string' || typeof value.seatsTotal !== 'number') return null;
    return { userId: value.userId, seatsTotal: value.seatsTotal };
  } catch {
    return null;
  }
}

export async function getSeatsSeen(): Promise<SeatsSeen | null> {
  try {
    return parseSeatsSeen(await AsyncStorage.getItem(REFERRAL_SEATS_SEEN_STORAGE_KEY));
  } catch {
    return null;
  }
}

export async function setSeatsSeen(seen: SeatsSeen): Promise<void> {
  try {
    await AsyncStorage.setItem(REFERRAL_SEATS_SEEN_STORAGE_KEY, JSON.stringify(seen));
  } catch {
    /* best-effort */
  }
}
