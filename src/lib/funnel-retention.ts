import type { FunnelAccountChoice } from '../store/funnel';

// =============================================================================
// Whether the pre-auth funnel survives a successful OTP verify.
// -----------------------------------------------------------------------------
// A new talent's categories, skills and stage name are read by the
// onboarding wizard's Basics step, which runs AFTER verify — clearing the
// funnel at verify made Basics re-ask the name and bounce to /funnel/cats.
// The wizard clears it once the profile is saved. Every other outcome
// (login, signup into an existing account, producer signup) has no reader
// left, so the funnel goes immediately rather than leaking into the next
// signup on this device.
// =============================================================================

export interface FunnelRetentionInput {
  mode: string | undefined;
  isNewAccount: boolean | undefined;
  acct: FunnelAccountChoice;
}

export function shouldKeepFunnelAfterVerify({
  mode,
  isNewAccount,
  acct,
}: FunnelRetentionInput): boolean {
  if (mode !== 'signup') return false;
  // `undefined` = an older server that does not report it; the talent
  // wizard copes with a funnel that turns out to be stale (409 path).
  if (isNewAccount === false) return false;
  return acct === 'adult';
}
