import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

import { getOwnReferrals } from '@/src/lib/referral-client';
import { inviteFriendsRowFrom, type InviteFriendsRow } from '@/src/lib/referral-invite';

// =============================================================================
// Whether Settings shows the talent's Invite friends row: only once
// GET /v1/me/referrals answered (an old server's 404 keeps it hidden).
// Re-read on every focus, so the seats left and the Founding Talent tag stay
// current. `enabled` is false for any other role: nothing is read.
// =============================================================================

const HIDDEN: InviteFriendsRow = { visible: false, seatsLeft: 0, founding: false };

export function useInviteFriendsRow(enabled: boolean): InviteFriendsRow {
  const [row, setRow] = useState<InviteFriendsRow>(HIDDEN);

  useFocusEffect(
    useCallback(() => {
      if (!enabled) return undefined;
      let cancelled = false;
      getOwnReferrals()
        .then((value) => {
          if (!cancelled) setRow(inviteFriendsRowFrom({ ok: true, value }));
        })
        .catch((error: unknown) => {
          // Keep a row already shown when a later refetch fails.
          if (!cancelled) setRow((prev) => (prev.visible ? prev : inviteFriendsRowFrom({ ok: false, error })));
        });
      return () => {
        cancelled = true;
      };
    }, [enabled]),
  );

  return enabled ? row : HIDDEN;
}
