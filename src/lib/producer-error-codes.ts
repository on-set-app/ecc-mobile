// =============================================================================
// Producer profile error codes — mirrored from the backend's ErrorCodes.
// -----------------------------------------------------------------------------
// Its own module (like role-error-codes.ts) so what branches on these stays
// testable without pulling api.ts into jest.
// =============================================================================

export const PRODUCER_ERROR_CODES = {
  /** 409 from POST /producers/me: this account already has a profile. */
  ProfileExists: 'PRODUCER_PROFILE_EXISTS',
  /**
   * 400 from POST/PATCH /producers/me (round 4 set 3, contract §5.1): the
   * account type is unknown, archived or outside the group.
   * `params: { accountTypeKey, accountGroup }`.
   */
  AccountTypeInvalid: 'PRODUCER_ACCOUNT_TYPE_INVALID',
} as const satisfies Record<string, string>;

export type ProducerErrorCode = (typeof PRODUCER_ERROR_CODES)[keyof typeof PRODUCER_ERROR_CODES];
