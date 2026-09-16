// =============================================================================
// Project error codes — mirrored from the backend's ErrorCodes.
// -----------------------------------------------------------------------------
// Its own module, not part of `project-client.ts`, because the parsers that
// branch on these codes must stay testable: project-client pulls in `api.ts`,
// which pulls in `expo-constants`, which jest cannot transform. Anything that
// imports it leaves the tested surface.
// =============================================================================

export const PROJECT_ERROR_CODES = {
  DeadlinePassed: 'PROJECT_DEADLINE_PASSED',
  NothingToReopen: 'PROJECT_NOTHING_TO_REOPEN',
  InvalidTransition: 'PROJECT_INVALID_TRANSITION',
  HasLiveBookings: 'PROJECT_HAS_LIVE_BOOKINGS',
  /** DELETE or PATCH on anything past DRAFT/REJECTED. */
  NotEditable: 'PROJECT_NOT_EDITABLE',
  /** Submit on a project with no roles attached. */
  RequiresRole: 'PROJECT_REQUIRES_ROLE',
  /** Submit before the producer's own account is verified. */
  ProducerNotVerified: 'PRODUCER_NOT_VERIFIED',
  /** A live project's roles cannot be restructured. */
  RolesFrozen: 'PROJECT_ROLES_FROZEN',
  /** Shoot dates are required for the action being attempted. */
  ShootDatesRequired: 'PROJECT_SHOOT_DATES_REQUIRED',
} as const satisfies Record<string, string>;

export type ProjectErrorCode =
  (typeof PROJECT_ERROR_CODES)[keyof typeof PROJECT_ERROR_CODES];
