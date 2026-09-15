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
  /** DELETE /projects/:id on anything past DRAFT/REJECTED. */
  NotEditable: 'PROJECT_NOT_EDITABLE',
} as const satisfies Record<string, string>;

export type ProjectErrorCode =
  (typeof PROJECT_ERROR_CODES)[keyof typeof PROJECT_ERROR_CODES];
