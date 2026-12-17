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
  /** 409 — a role added after the application deadline's Cairo day. */
  RoleDeadlinePassed: 'PROJECT_ROLE_DEADLINE_PASSED',
  NothingToReopen: 'PROJECT_NOTHING_TO_REOPEN',
  InvalidTransition: 'PROJECT_INVALID_TRANSITION',
  HasLiveBookings: 'PROJECT_HAS_LIVE_BOOKINGS',
  /** DELETE or PATCH on anything past DRAFT/REJECTED. */
  NotEditable: 'PROJECT_NOT_EDITABLE',
  /** Submit on a project with no roles attached. */
  RequiresRole: 'PROJECT_REQUIRES_ROLE',
  /** Submit before the producer's own account is verified. */
  ProducerNotVerified: 'PRODUCER_NOT_VERIFIED',
  /**
   * Round 4 set 2 (409, `params.state`). The server returns it only when an
   * ADMIN approves a project whose producer is not verified; submitting needs
   * no verification, so the app is never sent it. Listed so that a server
   * that does send it is answered like ProducerNotVerified.
   */
  ProducerVerificationRequired: 'PRODUCER_VERIFICATION_REQUIRED',
  /** A live project's roles cannot be restructured. */
  RolesFrozen: 'PROJECT_ROLES_FROZEN',
  /** Shoot dates are required for the action being attempted. */
  ShootDatesRequired: 'PROJECT_SHOOT_DATES_REQUIRED',
  /**
   * Round 4 (SET1-CONTRACT §G), same status as ShootDatesRequired. All three
   * belong to the application-deadline field: missing on a submit path; the
   * deadline's Cairo day is before today; it is after the shoot-start day.
   */
  ApplyDeadlineRequired: 'PROJECT_APPLY_DEADLINE_REQUIRED',
  ApplyDeadlinePast: 'PROJECT_APPLY_DEADLINE_PAST',
  ApplyDeadlineAfterShoot: 'PROJECT_APPLY_DEADLINE_AFTER_SHOOT',
  /** 409 — submit on a project with no governorate or no city (decision 6). */
  LocationRequired: 'PROJECT_LOCATION_REQUIRED',
  /** 409 — DELETE on a project that was ever published or has applications. */
  NotDeletable: 'PROJECT_NOT_DELETABLE',
  /** 400 — city is not one of the governorate's MajorCities. */
  CityInvalid: 'PROJECT_CITY_INVALID',
  /** 400 — a schedule date in the past; `params.field` names which. */
  DateInPast: 'PROJECT_DATE_IN_PAST',
  /** 400 — the cover key points at an upload that does not exist. */
  MediaUploadMissing: 'MEDIA_UPLOAD_MISSING',
  /**
   * Round 4 set 3 (§3.3), 400 — the `typeKey` sent on a create, or as a
   * change on an update, is not in the list (`params.archived: false`) or
   * was archived (`true`). `params: { typeKey, archived }`.
   */
  TypeInvalid: 'PROJECT_TYPE_INVALID',
  /**
   * §3.2, 409 — admin routes only (`params.existingTypeId`). The app never
   * calls them; mapped in case one surfaces.
   */
  TypeDuplicate: 'PROJECT_TYPE_DUPLICATE',
  /** §3.2, 409 — admin reorder with ids that are not the current set. Mapped likewise. */
  TypeStaleOrder: 'PROJECT_TYPE_STALE_ORDER',
} as const satisfies Record<string, string>;

export type ProjectErrorCode =
  (typeof PROJECT_ERROR_CODES)[keyof typeof PROJECT_ERROR_CODES];
