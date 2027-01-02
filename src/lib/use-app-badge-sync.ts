import { useEffect } from 'react';
import { AppState } from 'react-native';

import { clearBadges, refreshBadges, startBadges } from '../store/badges';
import type { SessionState } from '../store/session';

import { onSessionStatusForBadge, syncAppBadge } from './app-badge';
import { APP_STATE_ACTIVE } from './push-permission-watcher';

/**
 * Keeps the app-icon badge in step with the session, from the root layout:
 * a sync on app start once signed in and on every return to the foreground,
 * and a clear on sign-out. The rules live in ./app-badge.
 *
 * The in-app notification counts (the tab bar and in-page numbers,
 * src/store/badges.ts) ride on the same moments: read on sign-in and on
 * every return to the foreground, cleared on sign-out.
 */
export function useAppBadgeSync(status: SessionState['status']): void {
  useEffect(() => {
    onSessionStatusForBadge(status);
    if (status === 'signed-out') clearBadges();
    if (status !== 'signed-in') return;
    startBadges();
    const subscription = AppState.addEventListener('change', (next) => {
      if (next !== APP_STATE_ACTIVE) return;
      void syncAppBadge();
      void refreshBadges();
    });
    return () => subscription.remove();
  }, [status]);
}
