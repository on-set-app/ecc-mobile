import { useFocusEffect } from 'expo-router';
import { useCallback } from 'react';

import { getMyPlan } from '@/src/lib/account-client';
import { planOf } from '@/src/lib/plan';
import type { AccountPlan } from '@/src/shared/dto/plan';
import { setSessionPlan, useSession } from '@/src/store/session';

/**
 * The signed-in account's plan as the session holds it (TokenPair.user),
 * with no request: for a screen that only shows it (the producer Account
 * tab). Plan and Settings use useAccountPlan, which also checks it.
 */
export function useSessionPlan(): AccountPlan {
  const session = useSession();
  return planOf(session.status === 'signed-in' ? session.pair.user : null);
}

/**
 * The signed-in account's plan, from the session (TokenPair.user), checked
 * against GET /v1/me/plan each time the screen comes into focus. A failed
 * check keeps what the session says.
 */
export function useAccountPlan(): AccountPlan {
  const session = useSession();
  const userId = session.status === 'signed-in' ? session.pair.user.id : null;

  useFocusEffect(
    useCallback(() => {
      if (!userId) return undefined;
      let cancelled = false;
      getMyPlan()
        .then((view) => {
          if (!cancelled) void setSessionPlan(userId, view);
        })
        .catch(() => undefined);
      return () => {
        cancelled = true;
      };
    }, [userId]),
  );

  return planOf(session.status === 'signed-in' ? session.pair.user : null);
}
