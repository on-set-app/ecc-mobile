import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

import { getOwnProducerProfile } from '@/src/lib/producer-client';
import {
  parseVerificationChecks,
  verificationSummary,
  type VerificationAudience,
  type VerificationSummaryState,
} from '@/src/lib/verification-checks';
import { listOwnVerifications } from '@/src/lib/verification-client';

// =============================================================================
// The account's verification state for the Settings row ("Verified", "In
// review", "Not submitted"…), read on every focus so it is current after a
// check is sent. Read the same way as the status page: the checks on record,
// and for a producer the profile's `verified` flag, so a verified account
// with no check on file still reads Verified. Best-effort: null until read
// or when the read fails, and the row then says what the page is for.
// =============================================================================

export function useVerificationState(audience: VerificationAudience | null): VerificationSummaryState | null {
  const [state, setState] = useState<VerificationSummaryState | null>(null);

  useFocusEffect(
    useCallback(() => {
      if (!audience) return undefined;
      let live = true;
      void (async () => {
        try {
          const [checks, profile] = await Promise.all([
            listOwnVerifications(),
            audience === 'producer' ? getOwnProducerProfile().catch(() => null) : Promise.resolve(null),
          ]);
          const summary = verificationSummary(parseVerificationChecks(checks), {
            verified: profile?.verified === true,
          });
          if (live) setState(summary.state);
        } catch {
          // Keep what is on screen; the row still opens the status page.
        }
      })();
      return () => {
        live = false;
      };
    }, [audience]),
  );

  return state;
}
