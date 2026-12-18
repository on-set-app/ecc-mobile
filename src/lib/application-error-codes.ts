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
