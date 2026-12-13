import type { VerificationView } from '../shared/dto/verification';
import type { ProducerVerificationSummary } from './producer-verification';

// =============================================================================
// Producer verification state — what the "verify your account" surfaces show.
// -----------------------------------------------------------------------------
// QA 2026-11-02: the Projects banner only read `profile.verified`, so a
// producer whose submission was waiting for review was invited to verify
// again, filled the whole form, and got a 409 at the end. A PENDING request
// is a state of its own: nothing to do but wait.
//
// Round 4 set 2: on a server with the verification summary the banner reads
// the summary, like the Me row and the go-live note. One document in review
// while required ones are still missing is not "in review, no need to send
// again": the checklist is still asking. The rows decide only on a server
// without the summary (404).
// =============================================================================

export type ProducerVerificationState = 'verified' | 'pending' | 'none';

export function producerVerificationState(
  verified: boolean,
  verifications: readonly Pick<VerificationView, 'status'>[],
): ProducerVerificationState {
  if (verified) return 'verified';
  return verifications.some((v) => v.status === 'PENDING') ? 'pending' : 'none';
}

/**
 * The Projects tab banner: `none` = "verify your account" (with the way to
 * the status page), `pending` = "in review", `verified` or null = nothing.
 *
 * `summary` is null on a server without the route; then `verified` (the
 * profile's flag, null when the profile could not be read) and the check
 * rows (null when they could not be read) decide, as in set 1. If the rows
 * are missing, show no banner rather than risk inviting a second submission
 * over a pending one.
 */
export function producerVerificationBanner(input: {
  summary: ProducerVerificationSummary | null;
  verified: boolean | null;
  verifications: readonly Pick<VerificationView, 'status'>[] | null;
}): ProducerVerificationState | null {
  const { summary, verified, verifications } = input;
  if (!summary) {
    if (verified !== null && verifications) return producerVerificationState(verified, verifications);
    return verified ? 'verified' : null;
  }
  switch (summary.state) {
    case 'approved':
      return 'verified';
    case 'inReview':
      // Everything is sent only when the server names nothing more.
      return summary.missingKinds.length > 0 || summary.unknownMissing ? 'none' : 'pending';
    case 'notSubmitted':
    case 'rejected':
    case 'expired':
      return 'none';
    default:
      return null;
  }
}
