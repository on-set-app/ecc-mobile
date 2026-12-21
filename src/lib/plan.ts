import { AccountPlans, PlanViewSchema, type AccountPlan, type PlanView } from '../shared/dto/plan';

// =============================================================================
// FREE / PRO plans (contract B4). No charge, no price, no trial: the plan is
// chosen in the app and, in this step, changes nothing else in it.
// =============================================================================

/** The plans in the order the plan screen lists them. */
export const PLAN_OPTIONS: readonly AccountPlan[] = [AccountPlans.Free, AccountPlans.Pro];

/**
 * The account's plan. An answer or stored session without one, or with a
 * value this build does not know, reads as FREE.
 */
export function planOf(user: { plan?: string | null } | null | undefined): AccountPlan {
  return PLAN_OPTIONS.find((plan) => plan === user?.plan) ?? AccountPlans.Free;
}

/** GET / PUT /v1/me/plan, or null when the answer is not a plan. */
export function readPlanView(payload: unknown): PlanView | null {
  const parsed = PlanViewSchema.safeParse(payload);
  return parsed.success ? parsed.data : null;
}

/** A plan from a route param, or null for anything else. */
export function planParam(value: string | string[] | undefined): AccountPlan | null {
  const raw = Array.isArray(value) ? value[0] : value;
  return PLAN_OPTIONS.find((plan) => plan === raw) ?? null;
}

/** The locale keys for a plan's name and what it says. */
export function planCopyKeys(plan: AccountPlan): { name: string; body: string } {
  return { name: `plan.plans.${plan}.name`, body: `plan.plans.${plan}.body` };
}
