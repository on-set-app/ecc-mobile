import type MaterialIcons from '@expo/vector-icons/MaterialIcons';
import type { ComponentProps } from 'react';

import type { VerificationSummaryState } from '../lib/verification-checks';

// =============================================================================
// Verification state → words, icon and tone — single source of truth.
// -----------------------------------------------------------------------------
// The status pages (/verify-producer, /verify-identity) and the producer
// "Verification" row read a check's state from here, so the same state looks
// the same everywhere. Each state has its own words AND its own icon shape:
// the tone only reinforces them, it never carries the state alone.
// =============================================================================

export type VerificationStateTone = 'neutral' | 'success' | 'danger';

export interface VerificationStateMeta {
  labelKey: string;
  icon: ComponentProps<typeof MaterialIcons>['name'];
  tone: VerificationStateTone;
}

const META: Record<VerificationSummaryState, VerificationStateMeta> = {
  notSubmitted: { labelKey: 'verification.status.states.notSubmitted', icon: 'radio-button-unchecked', tone: 'neutral' },
  inReview: { labelKey: 'verification.status.states.inReview', icon: 'schedule', tone: 'neutral' },
  approved: { labelKey: 'verification.status.states.approved', icon: 'check-circle', tone: 'success' },
  rejected: { labelKey: 'verification.status.states.rejected', icon: 'cancel', tone: 'danger' },
  expired: { labelKey: 'verification.status.states.expired', icon: 'history', tone: 'neutral' },
  unknown: { labelKey: 'verification.status.states.unknown', icon: 'help-outline', tone: 'neutral' },
};

export const VERIFICATION_STATES = Object.keys(META) as VerificationSummaryState[];

export function verificationStateMeta(state: VerificationSummaryState): VerificationStateMeta {
  return META[state];
}

/**
 * Verification states that confirm something the person did: they submitted
 * (in review) or were approved. Rejected, expired and the rest are not.
 */
const SUCCESS_STATES: ReadonlySet<VerificationSummaryState> = new Set(['inReview', 'approved']);

/**
 * The success-moment trigger for a verification state icon
 * (docs/design/motion-guideline.md): the state itself when it confirms
 * something, else null. The icon fades in once, quietly, when the state
 * changes INTO one of these (not submitted → in review after the person
 * submits, in review → approved) and stays still otherwise
 * (`successFadePlays`).
 */
export function verificationSuccessTrigger(
  state: VerificationSummaryState,
): VerificationSummaryState | null {
  return SUCCESS_STATES.has(state) ? state : null;
}

/**
 * Whether the icon's quiet fade plays as the trigger goes from `previous` to
 * `current`: only on a change into a success, never on the same one again or
 * on a change out of one.
 */
export function successFadePlays(
  previous: VerificationSummaryState | null,
  current: VerificationSummaryState | null,
): boolean {
  return current !== null && current !== previous;
}

/**
 * The state as a status tag (DESIGN.md: three status tones): green once
 * approved, gold while in review, neutral otherwise. A rejection says so in
 * words and in the row's icon, never in red on the tag.
 */
export function verificationStateTagTone(state: VerificationSummaryState): 'neutral' | 'accent' | 'success' {
  if (state === 'approved') return 'success';
  return state === 'inReview' ? 'accent' : 'neutral';
}
