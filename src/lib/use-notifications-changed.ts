import { useIsFocused } from 'expo-router';
import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';

import { subscribeNotificationsChanged } from './notification-events';
import { APP_STATE_ACTIVE } from './push-permission-watcher';

/**
 * Calls `callback` while the screen is focused whenever the notifications
 * may have changed: a read mark made elsewhere (src/lib/notification-events.ts)
 * or a return to the app from the background, where a push may have been
 * tapped or read. An unfocused screen reads again on its next focus instead.
 * The latest callback is always the one called, so a screen can pass an
 * inline function.
 */
export function useNotificationsChanged(callback: () => void): void {
  const focused = useIsFocused();
  const latest = useRef(callback);
  useEffect(() => {
    latest.current = callback;
  }, [callback]);
  useEffect(() => {
    if (!focused) return;
    const unsubscribe = subscribeNotificationsChanged(() => latest.current());
    const subscription = AppState.addEventListener('change', (next) => {
      if (next === APP_STATE_ACTIVE) latest.current();
    });
    return () => {
      unsubscribe();
      subscription.remove();
    };
  }, [focused]);
}
