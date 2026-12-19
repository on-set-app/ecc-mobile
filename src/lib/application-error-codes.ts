// =============================================================================
// Application error codes — mirrored from the backend's ErrorCodes.
// -----------------------------------------------------------------------------
// Its own module for the same reason `project-error-codes.ts` is: anything
// that imports `api.ts` (and through it `expo-constants`) leaves the surface
// jest can transform.
// =============================================================================

export const APPLICATION_ERROR_CODES = {
  /** 409 — this talent has already applied to this role. */
  Exists: 'APPLICATION_EXISTS',
  /**
   * 403 — the role is not open to this talent. The case that reaches real
   * users is a minor applying to a non-KID role.
   */
  NotAllowed: 'APPLICATION_NOT_ALLOWED',
  /**
   * 409 — the call stopped taking applications: deadline passed, closed, or
   * its producer was suspended or deleted (was 403 NotAllowed before).
   */
  RoleNotOpen: 'ROLE_NOT_OPEN',
  /**
   * 403 — simplification step 2: the producer's shortlist, un-shortlist,
   * reject or new note while the talent has blocked them. Neutral on
   * purpose: it never says who blocked whom.
   */
  Closed: 'APPLICATION_CLOSED',
} as const satisfies Record<string, string>;

export type ApplicationErrorCode =
  (typeof APPLICATION_ERROR_CODES)[keyof typeof APPLICATION_ERROR_CODES];

/**
 * `params.reason` on 403 APPLICATION_NOT_ALLOWED when the talent applies to a
 * role of a producer they blocked (simplification step 2, contract §2.4).
 * Other NotAllowed answers carry no reason.
 */
export const APPLICATION_NOT_ALLOWED_REASONS = {
  ProducerBlocked: 'PRODUCER_BLOCKED',
} as const satisfies Record<string, string>;

/** Talent copy for applying to a producer they blocked. */
export const APPLY_PRODUCER_BLOCKED_COPY_KEY = 'applications.errors.producerBlocked';

/**
 * The talent's apply was refused because they blocked this role's producer.
 * Matched structurally on code + params.reason, like the other codes here.
 */
export function isApplyProducerBlockedError(value: unknown): boolean {
  if (typeof value !== 'object' || value === null) return false;
  const err = value as { code?: unknown; params?: unknown };
  if (err.code !== APPLICATION_ERROR_CODES.NotAllowed) return false;
  const params = err.params;
  return (
    typeof params === 'object' &&
    params !== null &&
    (params as { reason?: unknown }).reason === APPLICATION_NOT_ALLOWED_REASONS.ProducerBlocked
  );
}

/** The copy for 403 APPLICATION_CLOSED: neutral, never mentions a block. */
export const APPLICATION_CLOSED_COPY_KEY = 'applications.errors.closed';

/**
 * The producer's action was refused because the application is closed. The
 * screen shows "This application is closed." (api-error-copy.ts) and
 * re-reads the application. Matched structurally, like the other codes here.
 */
export function isApplicationClosedError(value: unknown): boolean {
  return (
    typeof value === 'object' &&
    value !== null &&
    (value as { code?: unknown }).code === APPLICATION_ERROR_CODES.Closed
  );
}
