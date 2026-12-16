import AsyncStorage from '@react-native-async-storage/async-storage';

import { inviteCodeFromText, isPlausibleReferralCode } from '../lib/referral-signup';
import type { SeatsSeen } from '../lib/referral-invite';

// =============================================================================
// Talent referral program — what the device keeps (docs/referral/CONTRACT.md).
// -----------------------------------------------------------------------------
//   * The code from an invite link opened while signed out, normalised. It
//     pre-fills the Referral code field and is cleared once a talent's role
//     is confirmed.
//   * The seats the Invite friends screen last showed, per account, for the
//     "seat earned" moment.
// Storage failures degrade to "nothing kept": both are conveniences.
// =============================================================================

export const PENDING_INVITE_STORAGE_KEY = 'ecc.referral.pendingInvite.v1';
export const REFERRAL_SEATS_SEEN_STORAGE_KEY = 'ecc.referral.seatsSeen.v1';

export async function setPendingInvite(raw: string): Promise<void> {
  const code = inviteCodeFromText(raw);
  if (!isPlausibleReferralCode(code)) return;
  try {
    await AsyncStorage.setItem(PENDING_INVITE_STORAGE_KEY, code);
  } catch {
    /* best-effort */
  }
}

export async function getPendingInvite(): Promise<string | null> {
  try {
    const value = await AsyncStorage.getItem(PENDING_INVITE_STORAGE_KEY);
    return value && isPlausibleReferralCode(value) ? value : null;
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
