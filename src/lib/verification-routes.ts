// =============================================================================
// Verification routes — the four screens behind "verify your account".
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
/** Talent identity: status page. Sent by the server as `actionRoute`. */
export const VERIFY_IDENTITY_ROUTE = '/verify-identity';
/** Talent identity: the Didit capture flow. */
export const VERIFY_IDENTITY_START_ROUTE = '/verify-identity/start';

/** Search param carrying the kind to preselect on the producer submit form. */
export const VERIFY_SUBMIT_KIND_PARAM = 'kind';

/** Notice routes that must land on a status page, never on a form. */
export const VERIFICATION_STATUS_ROUTES = [VERIFY_PRODUCER_ROUTE, VERIFY_IDENTITY_ROUTE] as const;
