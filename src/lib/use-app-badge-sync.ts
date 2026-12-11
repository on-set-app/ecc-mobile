import { useEffect } from 'react';
import { AppState } from 'react-native';

import type { SessionState } from '../store/session';

import { onSessionStatusForBadge, syncAppBadge } from './app-badge';
import { APP_STATE_ACTIVE } from './push-permission-watcher';

/**
 * Keeps the app-icon badge in step with the session, from the root layout:
 * a sync on app start once signed in and on every return to the foreground,
 * and a clear on sign-out. The rules live in ./app-badge.
 */
export function useAppBadgeSync(status: SessionState['status']): void {
  useEffect(() => {
    onSessionStatusForBadge(status);
    if (status !== 'signed-in') return;
    const subscription = AppState.addEventListener('change', (next) => {
      if (next === APP_STATE_ACTIVE) void syncAppBadge();
    });
    return () => subscription.remove();
  }, [status]);
}
