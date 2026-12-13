// =============================================================================
// Verification error codes — mirrored from the backend's ErrorCodes.
// -----------------------------------------------------------------------------
// Its own module (re-exported by verification-client) so the pure parsers
// that branch on these codes stay testable: verification-client pulls in
// `api.ts`, which jest cannot load.
//
//   VERIFICATION_PENDING_EXISTS     (409) that request is already in review
//   VERIFICATION_KIND_NOT_ALLOWED   (403) this account type can't file that kind
//   VERIFICATION_DOCUMENT_MISMATCH  (409) key isn't under the caller's prefix
//   VERIFICATION_ALREADY_APPROVED   (409) round 4 set 2: the kind is approved
//                                   and not yet in its renewal window;
//                                   params { kind, renewableFrom }
// =============================================================================

export const VERIFICATION_ERROR_CODES = {
  PendingExists: 'VERIFICATION_PENDING_EXISTS',
  KindNotAllowed: 'VERIFICATION_KIND_NOT_ALLOWED',
  DocumentMismatch: 'VERIFICATION_DOCUMENT_MISMATCH',
  AlreadyApproved: 'VERIFICATION_ALREADY_APPROVED',
} as const satisfies Record<string, string>;

export type VerificationErrorCode =
  (typeof VERIFICATION_ERROR_CODES)[keyof typeof VERIFICATION_ERROR_CODES];

/** Param of VERIFICATION_ALREADY_APPROVED: the ISO day the kind can be renewed from. */
export const VERIFICATION_RENEWABLE_FROM_PARAM = 'renewableFrom';
