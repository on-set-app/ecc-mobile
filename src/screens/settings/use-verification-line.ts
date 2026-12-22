import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

import { getOwnProducerProfile } from '@/src/lib/producer-client';
import { settingsVerificationLineKey } from '@/src/lib/settings-verification';
import { parseVerificationChecks, type VerificationAudience } from '@/src/lib/verification-checks';
import {
  listOwnVerifications,
  loadProducerVerificationSummaryQuietly,
} from '@/src/lib/verification-client';

// =============================================================================
// The Settings "Identity verification" row's second line (a translation
// key), read on every focus so it is current after a check is sent. Read from
// the same sources as the Account tab's row (src/lib/settings-verification),
// so the two never disagree. Best-effort: null until read or when the read
// fails, and the row then says what the page is for.
// =============================================================================

export function useVerificationLineKey(audience: VerificationAudience | null): string | null {
  const [lineKey, setLineKey] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      if (!audience) return undefined;
      let live = true;
      void (async () => {
        try {
          const producer = audience === 'producer';
          const [checks, summary, profile] = await Promise.all([
            // A failed list leaves the summary to decide, as on the Account tab.
            listOwnVerifications().catch(() => []),
            // Null on a server without the summary: the checks decide.
            producer ? loadProducerVerificationSummaryQuietly() : Promise.resolve(null),
            producer ? getOwnProducerProfile().catch(() => null) : Promise.resolve(null),
          ]);
          const key = settingsVerificationLineKey({
            audience,
            rows: parseVerificationChecks(checks),
            summary,
            verified: profile?.verified === true,
            now: new Date(),
          });
          if (live) setLineKey(key);
        } catch {
          // Keep what is on screen; the row still opens the status page.
        }
      })();
      return () => {
        live = false;
      };
    }, [audience]),
  );

  return lineKey;
}
