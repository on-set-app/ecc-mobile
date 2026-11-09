import { TRUST_LADDER_MAX } from '../shared/constants/trust';

// =============================================================================
// trust-checks — the four checks behind "3 of 4 checks done" (P-12).
// -----------------------------------------------------------------------------
// Mirrors ecc-backend/src/modules/talent/helpers/verified-count.ts, which is
// the only place the count is decided. The client gets `verifiedCount`,
// `completeness` and `idVerifiedAt`, which pin down three slots directly;
// the age slot (adult, or a minor with APPROVED guardian consent) is not on
// the wire, so it is whatever is left of the server's count. That keeps the
// list's ticks equal to `verifiedCount` by construction (story AC: "Count
// equals verifiedCount").
//
// Phone numbers are typed in onboarding but never SMS-verified, so the phone
// is NOT a check here — presenting it as one would be a false trust claim.
// =============================================================================

/** Mirror of the backend's TAPE_SLATE_COMPLETENESS_MIN: the profile slot's bar. */
export const TRUST_COMPLETENESS_MIN = 80;

export const TRUST_CHECK_KEYS = ['email', 'profile', 'age', 'id'] as const;
export type TrustCheckKey = (typeof TRUST_CHECK_KEYS)[number];

export interface TrustCheck {
  readonly key: TrustCheckKey;
  readonly done: boolean;
  /** When ON-SET recorded it, if the server says (only the ID check today). */
  readonly doneAt: string | null;
}

export interface TrustCheckInput {
  readonly verifiedCount: number;
  readonly completeness: number;
  readonly idVerifiedAt: string | null;
}

export function trustChecks({ verifiedCount, completeness, idVerifiedAt }: TrustCheckInput): TrustCheck[] {
  const profileDone = completeness >= TRUST_COMPLETENESS_MIN;
  const idDone = idVerifiedAt !== null;
  // Email is always filled: a session needs a code sent to the email.
  const known = 1 + (profileDone ? 1 : 0) + (idDone ? 1 : 0);
  const count = Math.min(Math.max(verifiedCount, 0), TRUST_LADDER_MAX);
  const ageDone = count - known >= 1;

  return [
    { key: 'email', done: true, doneAt: null },
    { key: 'profile', done: profileDone, doneAt: null },
    { key: 'age', done: ageDone, doneAt: null },
    { key: 'id', done: idDone, doneAt: idVerifiedAt },
  ];
}

/** How many of the checks are done (equals the server's verifiedCount). */
export function trustChecksDone(checks: readonly TrustCheck[]): number {
  return checks.filter((c) => c.done).length;
}
