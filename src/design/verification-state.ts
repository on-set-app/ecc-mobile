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
