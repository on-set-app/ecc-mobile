import { getAccessToken } from '../store/session';
import {
  DELETION_ERROR_CODES,
  deletionFlow,
  readDeletionResult,
  type DeletionFlow,
  type DeletionProof,
  type DeletionResult,
} from './account-deletion';
import { ApiError, apiRequest, refreshSessionNow } from './api';

// =============================================================================
// The account deletion calls (server draft 1, 2027-01; may still change, so
// every path and shape is here and in account-deletion.ts, nowhere else):
//   GET    /v1/me/deletion       → { methods }; 404 on a server without it
//   POST   /v1/me/deletion/code  → 204 (EMAIL_CODE accounts: emails a code)
//   POST   /v1/me/deletion       → { deletedAt, restorableUntil }
//   DELETE /v1/me                → today's call, for a server without the above
// POST /v1/me/deletion answers 401 REAUTH_FAILED for a wrong password, code
// or token. That 401 is not an expired session, so it must not go through
// apiRequest's refresh-and-resend (which would send the password twice and
// spend two of the sign-in-like tries): the call carries the access token
// itself, and only a 401 with another code refreshes and sends once more.
// =============================================================================

const DELETION_PATH = '/me/deletion';
const DELETION_CODE_PATH = '/me/deletion/code';
/** Today's call: DELETE removes the signed-in user (with the server's hold). */
const ME_PATH = '/me';
const HTTP_UNAUTHORIZED = 401;

/** How this account confirms, or the older-server fallback. */
export async function loadDeletionFlow(): Promise<DeletionFlow> {
  try {
    const payload = await apiRequest<unknown>(DELETION_PATH, { nonJsonErrorAsApiError: true });
    return deletionFlow({ ok: true, payload });
  } catch (error) {
    return deletionFlow({ ok: false, error });
  }
}

/** EMAIL_CODE: email the 6-digit code to the account's address. */
export function sendDeletionCode(): Promise<void> {
  return apiRequest<void>(DELETION_CODE_PATH, { method: 'POST' });
}

async function postDeletion(proof: DeletionProof): Promise<unknown> {
  const token = getAccessToken();
  if (!token) return apiRequest<unknown>(DELETION_PATH, { method: 'POST', body: proof });
  try {
    return await apiRequest<unknown>(DELETION_PATH, { method: 'POST', body: proof, accessToken: token });
  } catch (error) {
    const expired =
      error instanceof ApiError &&
      error.status === HTTP_UNAUTHORIZED &&
      error.code !== DELETION_ERROR_CODES.ReauthFailed;
    if (!expired || !(await refreshSessionNow())) throw error;
    const renewed = getAccessToken();
    return apiRequest<unknown>(DELETION_PATH, {
      method: 'POST',
      body: proof,
      ...(renewed ? { accessToken: renewed } : {}),
    });
  }
}

/**
 * Delete with a proof of the account; the server signs it out everywhere.
 * A 200 the app cannot read still means deleted: null then, and the caller
 * says so without the date.
 */
export async function requestAccountDeletion(proof: DeletionProof): Promise<DeletionResult | null> {
  return readDeletionResult(await postDeletion(proof));
}

/** An older server: today's DELETE /v1/me (no proof; the server holds the account for its hold period). */
export function deleteAccountLegacy(): Promise<void> {
  return apiRequest<void>(ME_PATH, { method: 'DELETE' });
}
