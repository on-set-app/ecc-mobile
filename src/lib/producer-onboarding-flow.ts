import {
  Roles,
  producerEntityTypeForGroup,
  type ProducerCompanyType,
  type ProducerEntityType,
  type UserRole,
} from '../shared/enums';
import { PRODUCER_ERROR_CODES } from './producer-error-codes';
import { VERIFY_PRODUCER_ROUTE } from './verification-routes';

// =============================================================================
// Producer sign-up (round 4 set 2, PLAN decision 4; set 3 contract §5.3) —
// the order of the wizard and where it lets go of the producer.
// -----------------------------------------------------------------------------
//   1. group         Production company / Brand / Agency / Independent
//                    professional. The group decides the entity type, and
//                    with it the documents asked for at verification.
//   2. type          that group's account types (set 3). Skipped when the
//                    group has one type or none: there is nothing to choose,
//                    so the only type is implied.
//   3. profile       name, contact person (organisations), mobile number,
//                    location; optional logo, about, website, social links.
//                    Continue creates the profile: a verification can only
//                    be filed by an account that has one.
//   4. verification  what is needed, then "Start verification" or "Later".
//
// A server without the account-type list (404, contract §5.4) gets the set-2
// wizard: no type step, `companyType` only, none of the new fields.
//
// Both ways out land on Create project, never on Me.
//
// The profile exists from the end of the profile step, so the verification
// step is remembered (the marker in src/store/producer-onboarding) until
// Start or Later is pressed: an app closed on it opens on it again.
// =============================================================================

export const PRODUCER_ONBOARDING_STEPS = ['group', 'type', 'profile', 'verification'] as const;
export type ProducerOnboardingStep = (typeof PRODUCER_ONBOARDING_STEPS)[number];

/**
 * 'current' — the set-3 wizard and fields; 'legacy' — the set-2 wizard, for
 * a server that answered 404 for the account-type list.
 */
export type ProducerWizardMode = 'current' | 'legacy';

export function producerWizardMode(support: 'unknown' | 'supported' | 'unsupported'): ProducerWizardMode {
  return support === 'unsupported' ? 'legacy' : 'current';
}

/**
 * The mode the group step settles, or null while the list's support is
 * still unknown (no answer yet, or a failed request): then nothing is locked
 * in and the create checks again.
 */
export function settledProducerWizardMode(
  support: 'unknown' | 'supported' | 'unsupported',
): ProducerWizardMode | null {
  return support === 'unknown' ? null : producerWizardMode(support);
}

/**
 * The body the create sends. Set 2 once it was settled, or when the server
 * has since answered 404 (even if set 3 was settled from the copy on disk:
 * nothing irreversible has happened before the create). A settled set 2 is
 * never upgraded mid-wizard: the set-2 body works on every server.
 */
export function producerCreateMode(
  settled: ProducerWizardMode | null,
  support: 'unknown' | 'supported' | 'unsupported',
): ProducerWizardMode {
  return settled === 'legacy' || support === 'unsupported' ? 'legacy' : 'current';
}

/**
 * A set-2 server refusing a set-3 body: 400 VALIDATION_FAILED with an issue
 * on `companyType` (it requires it and strips `accountGroup`). The create is
 * retried once with the set-2 body.
 */
export function isCompanyTypeRequiredError(err: unknown): boolean {
  if (typeof err !== 'object' || err === null) return false;
  const { code, params } = err as { code?: unknown; params?: { issues?: unknown } };
  if (code !== 'VALIDATION_FAILED' || !Array.isArray(params?.issues)) return false;
  return params.issues.some(
    (issue: unknown) =>
      typeof issue === 'object' &&
      issue !== null &&
      Array.isArray((issue as { path?: unknown }).path) &&
      (issue as { path: unknown[] }).path[0] === 'companyType',
  );
}

/** The steps this producer walks, in order. */
export function producerWizardSteps(input: {
  mode: ProducerWizardMode;
  /** The picked group has more than one type to choose from. */
  typeChoice: boolean;
}): ProducerOnboardingStep[] {
  return PRODUCER_ONBOARDING_STEPS.filter(
    (step) => step !== 'type' || (input.mode === 'current' && input.typeChoice),
  );
}

/** The step after `step` (itself when it is the last). */
export function nextProducerStep(
  steps: readonly ProducerOnboardingStep[],
  step: ProducerOnboardingStep,
): ProducerOnboardingStep {
  const index = steps.indexOf(step);
  return steps[Math.min(index + 1, steps.length - 1)] ?? step;
}

/**
 * The step before `step`, or null on the first. A step no longer in the
 * list (the type step after the list changed) goes back to the group.
 */
export function previousProducerStep(
  steps: readonly ProducerOnboardingStep[],
  step: ProducerOnboardingStep,
): ProducerOnboardingStep | null {
  const index = steps.indexOf(step);
  if (index < 0) return 'group';
  return index > 0 ? steps[index - 1] : null;
}

/** The order the group cards are shown in. */
export const PRODUCER_GROUP_ORDER: readonly ProducerCompanyType[] = [
  'studio',
  'brand',
  'agency',
  'freelance',
];

/**
 * The producer's home tab: what sits under Create project after sign-up, and
 * where every later sign-in lands (route-access's PRODUCER_HOME_HREF).
 */
export const PRODUCER_PROJECTS_ROUTE = '/(tabs)/projects';
/** The first step of the create-project wizard. */
export const CREATE_PROJECT_ROUTE = '/projects/new';

export type ProducerOnboardingChoice = 'start' | 'later';

export interface ProducerOnboardingLanding {
  /** Replaces the wizard, so there is no way back into it. */
  replace: string;
  /** Pushed on top, in order; the last one is what the producer sees. */
  push: string[];
}

/**
 * Where the wizard ends. "Later" shows Create project. "Start" shows the
 * verification page over it, so finishing (or backing out of) verification
 * still lands on Create project.
 */
export function producerOnboardingLanding(choice: ProducerOnboardingChoice): ProducerOnboardingLanding {
  return {
    replace: PRODUCER_PROJECTS_ROUTE,
    push: choice === 'start' ? [CREATE_PROJECT_ROUTE, VERIFY_PRODUCER_ROUTE] : [CREATE_PROJECT_ROUTE],
  };
}

/** The wizard's own route. */
export const PRODUCER_ONBOARDING_ROUTE = '/producer-onboarding';

/**
 * The root gate, for an account that already has a profile: back into the
 * wizard while its verification step is still unanswered. Producers only.
 */
export function resumesProducerOnboarding(input: { role: UserRole; pending: boolean }): boolean {
  return input.role === Roles.PRODUCER && input.pending;
}

/**
 * The step the wizard opens on. The marker only resumes an account whose
 * profile the server confirmed: stored state never stands in for a profile.
 */
export function producerOnboardingEntryStep(input: {
  profilePresent: boolean;
  pending: boolean;
}): ProducerOnboardingStep {
  return input.profilePresent && input.pending ? 'verification' : 'group';
}

/**
 * POST /producers/me answered "this account already has a profile": a create
 * that was retried after its first answer was lost. In the wizard that is a
 * success — the profile is there — not a reason to leave it.
 */
export function isProducerProfileExistsError(err: unknown): boolean {
  return (
    typeof err === 'object' &&
    err !== null &&
    (err as { code?: unknown }).code === PRODUCER_ERROR_CODES.ProfileExists
  );
}

/**
 * The groups Edit profile offers on a set-2 server (no account-type list).
 * A change of group that would change the
 * entity type is not offered: the verification documents differ, and the
 * server refuses the mismatch (400 VALIDATION_FAILED). `entityType` is null
 * when the server did not send one (a server from before the field, which
 * takes any group): then every group is offered.
 */
export function editableProducerGroups(entityType: ProducerEntityType | null): ProducerCompanyType[] {
  if (!entityType) return [...PRODUCER_GROUP_ORDER];
  return PRODUCER_GROUP_ORDER.filter((group) => producerEntityTypeForGroup(group) === entityType);
}
