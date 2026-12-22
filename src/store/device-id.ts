import AsyncStorage from '@react-native-async-storage/async-storage';
import { uuid } from 'expo';

import { REFERRAL_DEVICE_ID_MAX_LENGTH } from '../shared/dto/referral';

// =============================================================================
// The install id — a random UUID made once per install and kept on the device
// (docs/referral/CONTRACT.md §3, §4). It is sent as `deviceId` on a talent's
// POST /auth/account-type (B1) and as the X-Device-Id header on the referral reads, so the
// server can rate-limit code checks per device and flag a self-referral.
// It identifies the install, not the person: a reinstall makes a new one.
// `uuid.v4` is Expo's built-in native UUID (no new native module).
// =============================================================================

export const DEVICE_ID_STORAGE_KEY = 'ecc.referral.deviceId.v1';

let cached: string | null = null;
let inFlight: Promise<string | null> | null = null;

function isSendable(value: string | null): value is string {
  return typeof value === 'string' && value.length > 0 && value.length <= REFERRAL_DEVICE_ID_MAX_LENGTH;
}

async function readStored(): Promise<string | null> {
  try {
    const value = await AsyncStorage.getItem(DEVICE_ID_STORAGE_KEY);
    return isSendable(value) ? value : null;
  } catch {
    return null;
  }
}

async function makeAndKeep(): Promise<string | null> {
  let made: string;
  try {
    made = uuid.v4();
  } catch {
    return null;
  }
  if (!isSendable(made)) return null;
  try {
    await AsyncStorage.setItem(DEVICE_ID_STORAGE_KEY, made);
  } catch {
    /* kept in memory for this run */
  }
  return made;
}

/**
 * This install's id, made on first need. Null only when no UUID can be made;
 * callers then send nothing. A device that cannot keep it still gets one id
 * for the whole run.
 */
export function getDeviceId(): Promise<string | null> {
  if (cached) return Promise.resolve(cached);
  if (inFlight) return inFlight;
  inFlight = (async () => {
    try {
      const id = (await readStored()) ?? (await makeAndKeep());
      if (id) cached = id;
      return id;
    } finally {
      inFlight = null;
    }
  })();
  return inFlight;
}

export function resetDeviceIdForTests(): void {
  cached = null;
  inFlight = null;
}
