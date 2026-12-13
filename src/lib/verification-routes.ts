// =============================================================================
// Verification routes — the five screens behind "verify your account".
// -----------------------------------------------------------------------------
// The two status routes are a wire contract: the server puts them in
// `actionRoute` on verification notices (push + bell row), and round-3 builds
// expect them too (docs/round-4/SET1-CONTRACT.md §A3). Never rename them.
// Each opens the STATUS page; the forms live one level down.
// =============================================================================

/** Producer checks: status page. Sent by the server as `actionRoute`. */
export const VERIFY_PRODUCER_ROUTE = '/verify-producer';
/** Producer checks: the submit form (a modal over the status page). */
export const VERIFY_PRODUCER_SUBMIT_ROUTE = '/verify-producer/submit';
/** Producer (an individual, when the server says DIDIT): the Didit capture flow. */
export const VERIFY_PRODUCER_IDENTITY_ROUTE = '/verify-producer/identity';
/** Talent identity: status page. Sent by the server as `actionRoute`. */
export const VERIFY_IDENTITY_ROUTE = '/verify-identity';
/** Talent identity: the Didit capture flow. */
export const VERIFY_IDENTITY_START_ROUTE = '/verify-identity/start';

/**
 * Search param carrying the kind the producer submit form is opened on. One
 * kind, or several separated by a comma when the producer chooses between
 * them (an individual's national ID or passport); the first is preselected.
 */
export const VERIFY_SUBMIT_KIND_PARAM = 'kind';

/**
 * Search param set when the form is opened from the set-1 status page (a
 * server without the verification summary): the form shows the set-1 picker,
 * and `kind` only preselects in it.
 */
export const VERIFY_SUBMIT_LEGACY_PARAM = 'legacy';
export const VERIFY_SUBMIT_LEGACY_VALUE = '1';

/**
 * Search param on the producer identity route: the checklist action that
 * opened it (add / resubmit / renew). With one, the capture may be started
 * over an identity that is already approved.
 */
export const VERIFY_IDENTITY_ACTION_PARAM = 'action';

/** Notice routes that must land on a status page, never on a form. */
export const VERIFICATION_STATUS_ROUTES = [VERIFY_PRODUCER_ROUTE, VERIFY_IDENTITY_ROUTE] as const;
