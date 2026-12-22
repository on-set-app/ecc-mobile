import { z } from 'zod';

import { ConsentsInput } from './consent';

// =============================================================================
// Account plans (contract B4). Mirror of the backend's plan DTOs.
// -----------------------------------------------------------------------------
// FREE (every account's default) or PRO. Nothing is charged, bought or
// renewed, and in this step the plan changes no behaviour: no feature is
// gated or unlocked by it.
// =============================================================================

export const AccountPlanValues = ['FREE', 'PRO'] as const;
export const AccountPlanField = z.enum(AccountPlanValues);
export type AccountPlan = z.infer<typeof AccountPlanField>;

export const AccountPlans = {
  Free: 'FREE',
  Pro: 'PRO',
} as const satisfies Record<string, AccountPlan>;

/** GET /v1/me/plan and PUT /v1/me/plan answer this. */
export const PlanViewSchema = z.object({
  plan: AccountPlanField,
  /** ISO time of the last change; null if it never changed. */
  planChangedAt: z.string().nullable(),
});
export type PlanView = z.infer<typeof PlanViewSchema>;

/**
 * PUT /v1/me/plan. Asking for the plan the account already has changes
 * nothing. The PLAN_CONFIRMATION tick is optional on the wire; this app
 * always sends it.
 */
export const SetPlanInput = z.object({
  plan: AccountPlanField,
  consents: ConsentsInput.optional(),
});
export type SetPlanBody = z.infer<typeof SetPlanInput>;
