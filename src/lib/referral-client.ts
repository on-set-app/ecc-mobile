import type { OwnReferrals, ReferralCheckResult, SignupConfig } from '../shared/dto/referral';
import { ReferralCheckResult as ReferralCheckResultSchema, normalizeReferralCode } from '../shared/dto/referral';

import { getDeviceId } from '../store/device-id';

import { apiRequest } from './api';
import { signupConfigFrom } from './referral-signup';

// =============================================================================
// Talent referral program client (docs/referral/CONTRACT.md §2, §3, §5).
// POST /auth/account-type carries the code itself (auth-client.ts chooseAccountType).
// The referral reads send this install's id as X-Device-Id (§3: the server
// rate-limits invalid checks per device as well as per IP).
// =============================================================================

export const DEVICE_ID_HEADER = 'X-Device-Id';

async function deviceIdHeaders(): Promise<{ headers: Record<string, string> } | Record<string, never>> {
  const deviceId = await getDeviceId();
  return deviceId ? { headers: { [DEVICE_ID_HEADER]: deviceId } } : {};
}

/** The server caches the switch for 60 s; so does the app. */
const SIGNUP_CONFIG_TTL_MS = 60_000;

let cachedConfig: { value: SignupConfig; at: number } | null = null;
let inFlightConfig: Promise<SignupConfig> | null = null;

/**
 * GET /v1/public/signup-config, anonymous. Never throws: offline, an old
 * server (404) or a malformed answer read as "not required" (§2), and the
 * REFERRAL_CODE_REQUIRED error at POST /auth/account-type reveals the field instead.
 */
export function loadSignupConfig(): Promise<SignupConfig> {
  if (cachedConfig && Date.now() - cachedConfig.at < SIGNUP_CONFIG_TTL_MS) {
    return Promise.resolve(cachedConfig.value);
  }
  if (inFlightConfig) return inFlightConfig;
  inFlightConfig = (async () => {
    try {
      const value = signupConfigFrom(
        await apiRequest<unknown>('/public/signup-config', { method: 'GET', anonymous: true }),
      );
      cachedConfig = { value, at: Date.now() };
      return value;
    } catch {
      return signupConfigFrom(null);
    } finally {
      inFlightConfig = null;
    }
  })();
  return inFlightConfig;
}

/**
 * GET /v1/referrals/:code, anonymous; reserves nothing. Throws on a failed
 * request (offline, 429) and on an answer this build cannot read.
 */
export async function checkReferralCode(code: string): Promise<ReferralCheckResult> {
  const normalised = normalizeReferralCode(code);
  const payload = await apiRequest<unknown>(`/referrals/${encodeURIComponent(normalised)}`, {
    method: 'GET',
    anonymous: true,
    ...(await deviceIdHeaders()),
  });
  return ReferralCheckResultSchema.parse(payload);
}

/** GET /v1/me/referrals — talent only; creates the personal code. */
export async function getOwnReferrals(): Promise<OwnReferrals> {
  return apiRequest<OwnReferrals>('/me/referrals', { method: 'GET', ...(await deviceIdHeaders()) });
}
