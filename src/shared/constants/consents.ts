// =============================================================================
// Stored tick boxes (consents): the kinds, their versions and what a tick is
// given for. Mirror of the backend's shared consent constants (contract B5,
// with B4's plan confirmation).
// -----------------------------------------------------------------------------
// Every tick the user gives is stored by the server as one consent row, with
// the version of the wording the app showed. The app keeps that wording per
// kind and version in its locale files (`consents.ticks.<KIND>.<version>`).
// When a wording changes, append a new version here and ship its copy; the
// old version stays accepted, so installed builds keep working.
// =============================================================================

/** Every kind the server stores. The list grows; a reader must accept others. */
export const ConsentKindValues = [
  'TERMS',
  'PRIVACY',
  'APPLY_AVAILABLE_FOR_DATES',
  'APPLY_SHARE_PROFILE',
  'PROJECT_LEGITIMATE_CASTING',
  'OFFER_NO_PAYMENTS_OR_CONTRACTS',
  'REPORT_GOOD_FAITH',
  'PLAN_CONFIRMATION',
] as const;
export type ConsentKind = (typeof ConsentKindValues)[number];

/** The kinds given by ticking a box on an action (not Terms / Privacy). */
export const ConsentTickKindValues = [
  'APPLY_AVAILABLE_FOR_DATES',
  'APPLY_SHARE_PROFILE',
  'PROJECT_LEGITIMATE_CASTING',
  'OFFER_NO_PAYMENTS_OR_CONTRACTS',
  'REPORT_GOOD_FAITH',
  'PLAN_CONFIRMATION',
] as const satisfies readonly ConsentKind[];
export type ConsentTickKind = (typeof ConsentTickKindValues)[number];

export const ConsentTickKinds = {
  ApplyAvailableForDates: 'APPLY_AVAILABLE_FOR_DATES',
  ApplyShareProfile: 'APPLY_SHARE_PROFILE',
  ProjectLegitimateCasting: 'PROJECT_LEGITIMATE_CASTING',
  OfferNoPaymentsOrContracts: 'OFFER_NO_PAYMENTS_OR_CONTRACTS',
  ReportGoodFaith: 'REPORT_GOOD_FAITH',
  PlanConfirmation: 'PLAN_CONFIRMATION',
} as const satisfies Record<string, ConsentTickKind>;

/**
 * Every version each tick kind has had, oldest first. Append-only: the last
 * entry is the wording the app shows now (currentConsentVersion).
 */
export const CONSENT_TICK_VERSIONS = {
  APPLY_AVAILABLE_FOR_DATES: ['2026-12-21'],
  APPLY_SHARE_PROFILE: ['2026-12-21'],
  PROJECT_LEGITIMATE_CASTING: ['2026-12-21'],
  OFFER_NO_PAYMENTS_OR_CONTRACTS: ['2026-12-21'],
  REPORT_GOOD_FAITH: ['2026-12-21'],
  PLAN_CONFIRMATION: ['2026-12-21'],
} as const satisfies Record<ConsentTickKind, readonly [string, ...string[]]>;

/** The version of a tick kind's wording the app shows and sends today. */
export function currentConsentVersion(kind: ConsentTickKind): string {
  const versions: readonly string[] = CONSENT_TICK_VERSIONS[kind];
  return versions[versions.length - 1];
}

export function isConsentKind(value: string): value is ConsentKind {
  return (ConsentKindValues as readonly string[]).includes(value);
}

export function isConsentTickKind(value: string): value is ConsentTickKind {
  return (ConsentTickKindValues as readonly string[]).includes(value);
}

/** What a stored tick was given for (`context.type`); null for Terms / Privacy. */
export const ConsentContextTypeValues = [
  'APPLICATION',
  'PROJECT',
  'BOOKING',
  'REPORT',
  'PLAN_CHANGE',
] as const;
export type ConsentContextType = (typeof ConsentContextTypeValues)[number];

export function isConsentContextType(value: string): value is ConsentContextType {
  return (ConsentContextTypeValues as readonly string[]).includes(value);
}

/** Server limits on the `consents` input (400 VALIDATION_FAILED past them). */
export const CONSENT_KIND_MAX_LENGTH = 64;
export const CONSENT_VERSION_MAX_LENGTH = 40;
export const CONSENTS_MAX_ITEMS = 10;

/** The two refusals of a tick (400), with `params.field` = `consents.<i>.kind|version`. */
export const CONSENT_ERROR_CODES = {
  /** A kind that is unknown, or known but not allowed on that endpoint (new in B5). */
  KindNotAllowed: 'CONSENT_KIND_NOT_ALLOWED',
  /** A version this kind has never had. */
  VersionUnknown: 'CONSENT_VERSION_UNKNOWN',
} as const satisfies Record<string, string>;
