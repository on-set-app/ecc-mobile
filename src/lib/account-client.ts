import type { MyConsentPage } from '../shared/dto/consent';
import type { PlanView, SetPlanBody } from '../shared/dto/plan';
import { ApiError, apiRequest } from './api';
import { MY_CONSENTS_PAGE_SIZE, readMyConsentPage } from './my-consents';
import { readPlanView } from './plan';

// =============================================================================
// The signed-in account's plan (contract B4) and its stored ticks (B5).
// -----------------------------------------------------------------------------
//   GET /v1/me/plan            → { plan, planChangedAt }
//   PUT /v1/me/plan            → the same, after the change (idempotent)
//   GET /v1/me/consents        → a page of stored ticks, newest first
// Errors: 403 ACCOUNT_SUSPENDED (PUT only), 400 VALIDATION_FAILED,
// CONSENT_KIND_NOT_ALLOWED, CONSENT_VERSION_UNKNOWN. An answer the app
// cannot read is a failure on the server's side (502), so the caller keeps
// what it shows and says "something went wrong on our side".
// =============================================================================

const UNREADABLE_ANSWER_STATUS = 502;

function planOrThrow(payload: unknown): PlanView {
  const view = readPlanView(payload);
  if (!view) throw new ApiError(UNREADABLE_ANSWER_STATUS, undefined, 'Unreadable plan answer');
  return view;
}

export async function getMyPlan(): Promise<PlanView> {
  return planOrThrow(await apiRequest<unknown>('/me/plan', { method: 'GET' }));
}

export async function setMyPlan(body: SetPlanBody): Promise<PlanView> {
  return planOrThrow(await apiRequest<unknown>('/me/plan', { method: 'PUT', body }));
}

export async function listMyConsents(cursor: string | null): Promise<MyConsentPage> {
  const search = new URLSearchParams({ limit: String(MY_CONSENTS_PAGE_SIZE) });
  if (cursor) search.set('cursor', cursor);
  const page = readMyConsentPage(await apiRequest<unknown>(`/me/consents?${search.toString()}`, { method: 'GET' }));
  if (!page) throw new ApiError(UNREADABLE_ANSWER_STATUS, undefined, 'Unreadable consents answer');
  return page;
}
