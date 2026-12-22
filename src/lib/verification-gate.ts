import { PROJECT_ERROR_CODES } from './project-error-codes';
import { VERIFY_PRODUCER_ROUTE } from './verification-routes';

// =============================================================================
// The server's verification gates, and where each leads.
// -----------------------------------------------------------------------------
// ID verification is not part of sign-up any more: a producer's setup ends
// on Account ready, and verification is offered from Settings > Verification
// and the Projects tab. Every server gate stays — a project can't go live
// and a role for minors can't be added until the producer is verified — so
// a screen that meets one must not end in a bare error: it says why and
// offers the way to verification. This is the one place that knows which
// refusals are gates.
//
//   403 PRODUCER_NOT_VERIFIED           (submit, roles for minors, search)
//   409 PRODUCER_VERIFICATION_REQUIRED  (answered like the 403)
//
// No talent gate exists on the server: a guardian's identity is offered
// from the guardian card (VERIFY_IDENTITY_ROUTE), not by a refusal.
// =============================================================================

const PRODUCER_VERIFICATION_GATES: readonly string[] = [
  PROJECT_ERROR_CODES.ProducerNotVerified,
  PROJECT_ERROR_CODES.ProducerVerificationRequired,
];

/** Where a refusal leads when it is a verification gate; null otherwise. */
export function verificationGateRoute(refusal: unknown): string | null {
  if (typeof refusal !== 'object' || refusal === null) return null;
  const code = (refusal as { code?: unknown }).code;
  return typeof code === 'string' && PRODUCER_VERIFICATION_GATES.includes(code) ? VERIFY_PRODUCER_ROUTE : null;
}
