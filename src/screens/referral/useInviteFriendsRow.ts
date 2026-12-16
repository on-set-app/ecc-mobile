import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

import { getOwnReferrals } from '@/src/lib/referral-client';
import { inviteFriendsRowFrom } from '@/src/lib/referral-invite';

// =============================================================================
// Whether the talent's Profile tab shows the Invite friends row: only once
// GET /v1/me/referrals answered (an old server's 404 keeps it hidden).
// Re-read on every focus, so the seats left stay current.
// =============================================================================

export function useInviteFriendsRow(): { visible: boolean; seatsLeft: number } {
  const [row, setRow] = useState({ visible: false, seatsLeft: 0 });

  useFocusEffect(
    useCallback(() => {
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
    }, []),
  );

  return row;
}
