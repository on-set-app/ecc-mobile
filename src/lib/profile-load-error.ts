// =============================================================================
// Why a talent profile would not open, in words a producer can act on.
// -----------------------------------------------------------------------------
// QA 2026-11-02: an unapproved producer opening a talent profile got the
// server's English text and no Back. Kept free of api.ts so it is testable.
// =============================================================================

export type ProfileLoadError = 'notVerified' | 'unavailable' | 'notFound' | 'generic';

const PRODUCER_NOT_VERIFIED = 'PRODUCER_NOT_VERIFIED';

export function profileLoadErrorKind(err: {
  readonly status?: number;
  readonly code?: string;
}): ProfileLoadError {
  // A producer who is not verified yet is refused talent profiles; other
  // refusals (a block, the search lock) must not send them to verify.
  if (err.code === PRODUCER_NOT_VERIFIED) return 'notVerified';
  if (err.status === 403) return 'unavailable';
  if (err.status === 404) return 'notFound';
  return 'generic';
}
