import { Roles } from '../shared/enums';
import type { FunnelAccountChoice } from '../store/funnel';

import { TALENT_FUNNEL_ROUTES } from './auth-routes';

// =============================================================================
// What is left of the sign-up flow's decisions once the account exists. The
// email-code steps (code screen, account type, the `signup` block) went with
// the join / sign-in redesign (2026-12-17); how a new account is told from an
// existing one, and where each goes, is src/lib/post-auth.ts.
// =============================================================================

export type SignupRole = typeof Roles.TALENT | typeof Roles.PRODUCER;

export function roleFromAccountChoice(acct: FunnelAccountChoice): SignupRole {
  return acct === 'agent' ? Roles.PRODUCER : Roles.TALENT;
}

export function accountChoiceFromRole(role: SignupRole): FunnelAccountChoice {
  return role === Roles.PRODUCER ? 'agent' : 'adult';
}

/**
 * Categories and skills now come after the account exists and before the
 * profile wizard, which cannot create a profile without a category.
 */
export function talentOnboardingEntryRoute(input: {
  profileExists: boolean;
  categoryCount: number;
}): typeof TALENT_FUNNEL_ROUTES.Cats | null {
  if (input.profileExists || input.categoryCount > 0) return null;
  return TALENT_FUNNEL_ROUTES.Cats;
}

/** The talent step bar: Account · What you do · Skills · Profile. */
export const TALENT_SIGNUP_STEP_ORDER = ['account', 'cats', 'skills', 'profile'] as const;

export type TalentSignupStepKey = (typeof TALENT_SIGNUP_STEP_ORDER)[number];

export function talentSignupStepIndex(key: TalentSignupStepKey): number {
  return TALENT_SIGNUP_STEP_ORDER.indexOf(key);
}
