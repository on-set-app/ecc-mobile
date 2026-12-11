import { useEffect, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

import type { PushPermission } from './notification-primer';
import { createPushPermissionWatcher } from './push-permission-watcher';
import { ensurePushRegistration, getPushPermission } from './push-registration';

// =============================================================================
// The app's one push-permission watcher (round 4, C2), wired to the real
// AppState, the OS permission read and the existing token registration. The
// logic and its tests live in ./push-permission-watcher.
// =============================================================================

const watcher = createPushPermissionWatcher({
  getPermission: getPushPermission,
  register: ensurePushRegistration,
  appState: { addEventListener: (type, listener) => AppState.addEventListener(type, listener) },
});

/**
 * The OS notification permission (status + canAskAgain), re-checked whenever
 * the app returns to the foreground. null until the first read, and wherever
 * the permission API is unavailable (Expo Go, web).
 */
export function usePushPermission(): PushPermission | null {
  return useSyncExternalStore(watcher.subscribe, watcher.getSnapshot, watcher.getSnapshot);
}

/** Re-read the permission now: on screen focus, or after our own prompt. */
export function refreshPushPermission(): Promise<void> {
  return watcher.refresh();
}

/**
 * Keep the watcher running without reading its value: the root layout holds
 * this while signed in, so switching notifications on in system Settings
 * registers the device on return, whichever screen is showing.
 */
export function useWatchPushPermission(active: boolean): void {
  useEffect(() => {
    if (!active) return undefined;
    return watcher.subscribe(() => undefined);
  }, [active]);
}
