import type { MyConsentPage } from '../shared/dto/consent';
import { ApiError, apiRequest } from './api';
import { MY_CONSENTS_PAGE_SIZE, readMyConsentPage } from './my-consents';

// =============================================================================
// The signed-in account's stored ticks (contract B5).
// -----------------------------------------------------------------------------
//   GET /v1/me/consents        → a page of stored ticks, newest first
// Errors: 400 VALIDATION_FAILED. An answer the app cannot read is a failure
// on the server's side (502), so the caller keeps what it shows and says
// "something went wrong on our side".
// =============================================================================

const UNREADABLE_ANSWER_STATUS = 502;

export async function listMyConsents(cursor: string | null): Promise<MyConsentPage> {
  const search = new URLSearchParams({ limit: String(MY_CONSENTS_PAGE_SIZE) });
  if (cursor) search.set('cursor', cursor);
  const page = readMyConsentPage(await apiRequest<unknown>(`/me/consents?${search.toString()}`, { method: 'GET' }));
  if (!page) throw new ApiError(UNREADABLE_ANSWER_STATUS, undefined, 'Unreadable consents answer');
  return page;
}
