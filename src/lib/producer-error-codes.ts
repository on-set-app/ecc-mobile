// =============================================================================
// Producer profile error codes — mirrored from the backend's ErrorCodes.
// -----------------------------------------------------------------------------
// Its own module (like role-error-codes.ts) so what branches on these stays
// testable without pulling api.ts into jest.
// =============================================================================

export const PRODUCER_ERROR_CODES = {
  /** 409 from POST /producers/me: this account already has a profile. */
  ProfileExists: 'PRODUCER_PROFILE_EXISTS',
} as const satisfies Record<string, string>;

export type ProducerErrorCode = (typeof PRODUCER_ERROR_CODES)[keyof typeof PRODUCER_ERROR_CODES];
