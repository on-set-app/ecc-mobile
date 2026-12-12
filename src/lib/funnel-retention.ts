import type { FunnelAccountChoice } from '../store/funnel';

// =============================================================================
// Whether the pre-auth funnel survives a successful OTP verify.
// -----------------------------------------------------------------------------
// A new talent's categories, skills and stage name are read by the
// onboarding wizard's Basics step, which runs AFTER verify — clearing the
// funnel at verify made Basics re-ask the name and bounce to /funnel/cats.
// The wizard clears it once the profile is saved. Every other outcome
// (login, producer signup) has no reader left, so the funnel goes
// immediately rather than leaking into the next signup on this device.
//
// `TokenPair.isNewAccount` is not read: a sign-up verify that succeeds is a
// sign-up even when the server finished a half-made row and answers false
// (a finished account answers ACCOUNT_EXISTS and never gets here).
// =============================================================================

export interface FunnelRetentionInput {
  mode: string | undefined;
  acct: FunnelAccountChoice;
}

export function shouldKeepFunnelAfterVerify({ mode, acct }: FunnelRetentionInput): boolean {
  if (mode !== 'signup') return false;
  return acct === 'adult';
}
