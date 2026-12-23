import {
  producerEntityTypeForGroup,
  type ProducerCompanyType,
  type ProducerEntityType,
} from '../shared/enums';
import { PRODUCER_ERROR_CODES } from './producer-error-codes';

// =============================================================================
// Producer setup (round 4 set 2; set 3 contract §5.3; the design's setup
// flow) — which create body the one setup form sends, and the routes around
// it. The form is app/producer-onboarding.tsx; its fields and body are
// src/lib/producer-profile-form.ts. It ends on Account ready (/setup-done):
// verification is offered from Settings and the Projects tab, not here.
//
// A server without the account-type list (404, contract §5.4) gets the
// set-2 body: `companyType` only, none of the new fields.
// =============================================================================

/**
 * 'current' — the set-3 body and fields; 'legacy' — the set-2 body, for
 * a server that answered 404 for the account-type list.
 */
export type ProducerWizardMode = 'current' | 'legacy';

/**
 * The body the create sends. Set 2 once a create fell back to it, or when
 * the server answers 404 for the list. A settled set 2 is never upgraded:
 * the set-2 body works on every server.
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

/** The order the groups are offered in (Edit profile on a set-2 server). */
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

/** The setup form's own route. */
export const PRODUCER_ONBOARDING_ROUTE = '/producer-onboarding';

/**
 * POST /producers/me answered "this account already has a profile": a create
 * that was retried after its first answer was lost. In the setup that is a
 * success — the profile is there — not a reason to stop.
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
