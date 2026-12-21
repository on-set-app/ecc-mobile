import type { PlanView, SetPlanBody } from '../shared/dto/plan';
import { ApiError, apiRequest } from './api';
import { readPlanView } from './plan';

// =============================================================================
// The signed-in account's plan (contract B4).
// -----------------------------------------------------------------------------
//   GET /v1/me/plan            → { plan, planChangedAt }
//   PUT /v1/me/plan            → the same, after the change (idempotent)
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
