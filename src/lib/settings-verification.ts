import { producerVerificationRow, type ProducerVerificationSummary } from './producer-verification';
import {
  verificationSummary,
  type VerificationAudience,
  type VerificationCheckRow,
} from './verification-checks';

// =============================================================================
// The Settings "Identity verification" row's second line, from the same
// sources as the rest of the app, so Settings never disagrees with them:
//   producer — the Account tab's row (producerVerificationRow): the server's
//              verification summary, or on a server without it what the
//              check rows and the profile's `verified` flag say;
//   talent   — the account state from the check rows, as on the status page.
// Approved and not submitted read "Verified" / "Not verified"; every other
// state (in review, rejected, expiring soon, expired…) uses the row's words.
// =============================================================================

const STATE_PREFIX = 'verification.status.states.';

export interface SettingsVerificationInput {
  audience: VerificationAudience;
  /** parseVerificationChecks of GET /verifications/me, newest first. */
  rows: readonly VerificationCheckRow[];
  /** Producer only: the summary, null on a server without the route. */
  summary: ProducerVerificationSummary | null;
  /** Producer only: the profile's `verified` flag. */
  verified: boolean;
  now: Date;
}

/** A translation key for the row's second line. */
export function settingsVerificationLineKey(input: SettingsVerificationInput): string {
  const valueKey =
    input.audience === 'producer'
      ? producerVerificationRow(
          input.summary,
          verificationSummary(input.rows, { verified: input.verified }),
          input.now,
          input.rows,
        ).valueKey
      : `${STATE_PREFIX}${verificationSummary(input.rows).state}`;
  if (valueKey === `${STATE_PREFIX}approved`) return 'settings.verified';
  if (valueKey === `${STATE_PREFIX}notSubmitted`) return 'settings.notVerified';
  return valueKey;
}
