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
} as const satisfies Record<string, string>;

export type ApplicationErrorCode =
  (typeof APPLICATION_ERROR_CODES)[keyof typeof APPLICATION_ERROR_CODES];
