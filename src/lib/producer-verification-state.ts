import type { VerificationView } from '../shared/dto/verification';

// =============================================================================
// Producer verification state — what the "verify your account" surfaces show.
// -----------------------------------------------------------------------------
// QA 2026-11-02: the Projects banner only read `profile.verified`, so a
// producer whose submission was waiting for review was invited to verify
// again, filled the whole form, and got a 409 at the end. A PENDING request
// is a state of its own: nothing to do but wait.
// =============================================================================

export type ProducerVerificationState = 'verified' | 'pending' | 'none';

export function producerVerificationState(
  verified: boolean,
  verifications: readonly Pick<VerificationView, 'status'>[],
): ProducerVerificationState {
  if (verified) return 'verified';
  return verifications.some((v) => v.status === 'PENDING') ? 'pending' : 'none';
}
