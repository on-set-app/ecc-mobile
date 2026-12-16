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
// Producer sign-up (round 4 set 2, PLAN decision 4) — the order of the wizard
// and where it lets go of the producer.
// -----------------------------------------------------------------------------
//   1. group         Production company / Brand / Agency / Independent
//                    professional. The group decides the entity type, and
//                    with it the documents asked for in step 3.
//   2. profile       name, location, link, mobile number. Continue creates
//                    the profile: a verification can only be filed by an
//                    account that has one.
//   3. verification  what is needed, then "Start verification" or "Later".
//
// Both ways out land on Create project, never on Me.
//
// The profile exists from the end of step 2, so step 3 is remembered (the
// marker in src/store/producer-onboarding) until Start or Later is pressed:
// an app closed on step 3 opens on it again instead of skipping the landing.
// =============================================================================

export const PRODUCER_ONBOARDING_STEPS = ['group', 'profile', 'verification'] as const;
export type ProducerOnboardingStep = (typeof PRODUCER_ONBOARDING_STEPS)[number];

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
 * The groups Edit profile offers. A change of group that would change the
 * entity type is not offered: the verification documents differ, and the
 * server refuses the mismatch (400 VALIDATION_FAILED). `entityType` is null
 * when the server did not send one (a server from before the field, which
 * takes any group): then every group is offered.
 */
export function editableProducerGroups(entityType: ProducerEntityType | null): ProducerCompanyType[] {
  if (!entityType) return [...PRODUCER_GROUP_ORDER];
  return PRODUCER_GROUP_ORDER.filter((group) => producerEntityTypeForGroup(group) === entityType);
}
