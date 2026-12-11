import type { PushPermission } from './notification-primer';

// =============================================================================
// Push permission watcher (round 4, C2) — pure controller, no React, no
// native modules; AppState and the permission read are injected.
// -----------------------------------------------------------------------------
// The OS permission can change behind the app's back (system Settings). This
// re-reads it whenever the app returns to the foreground, so
//   - a "notifications are off" tip disappears as soon as they are on, and
//   - the device registers its push token at that moment (the existing
//     `ensurePushRegistration`, injected as `register`), not at next launch.
//
// Registration runs once per switch-on: only when a read says granted and
// the last known answer was not. A first read that is already granted does
// nothing here, because app start already registered (app/_layout.tsx).
//
// Shaped for `useSyncExternalStore`: the snapshot keeps its identity until
// status or canAskAgain actually changes. The AppState listener exists only
// while someone is subscribed.
// =============================================================================

/** The AppState value meaning "in the foreground and receiving events". */
export const APP_STATE_ACTIVE = 'active';

const APP_STATE_CHANGE = 'change';

export interface PushPermissionWatcherDeps {
  /** The OS permission, without prompting; null when it cannot be read. */
  getPermission: () => Promise<PushPermission | null>;
  /** The existing push-token registration. */
  register: () => Promise<unknown>;
  /** The slice of React Native's AppState this needs. */
  appState: {
    addEventListener: (type: 'change', listener: (state: string) => void) => { remove: () => void };
  };
}

export interface PushPermissionWatcher {
  /** null until the first successful read. */
  getSnapshot(): PushPermission | null;
  subscribe(listener: () => void): () => void;
  /** Re-read now (screen focus, after our own prompt). Never rejects. */
  refresh(): Promise<void>;
}

export function createPushPermissionWatcher(deps: PushPermissionWatcherDeps): PushPermissionWatcher {
  let snapshot: PushPermission | null = null;
  let readSeq = 0;
  let appStateSubscription: { remove: () => void } | null = null;
  const listeners = new Set<() => void>();

  const apply = (next: PushPermission) => {
    const previous = snapshot;
    if (previous && previous.status === next.status && previous.canAskAgain === next.canAskAgain) return;
    snapshot = { status: next.status, canAskAgain: next.canAskAgain };
    listeners.forEach((listener) => listener());
    if (previous && previous.status !== 'granted' && next.status === 'granted') {
      // Fire-and-forget: push is best-effort and must not hold the UI.
      void deps.register().catch(() => undefined);
    }
  };

  const refresh = async (): Promise<void> => {
    const seq = ++readSeq;
    let next: PushPermission | null;
    try {
      next = await deps.getPermission();
    } catch {
      return;
    }
    // A slower, older read must not overwrite a newer answer.
    if (seq !== readSeq || !next) return;
    apply(next);
  };

  return {
    getSnapshot: () => snapshot,
    refresh,
    subscribe(listener) {
      listeners.add(listener);
      if (!appStateSubscription) {
        appStateSubscription = deps.appState.addEventListener(APP_STATE_CHANGE, (state) => {
          if (state === APP_STATE_ACTIVE) void refresh();
        });
        void refresh();
      }
      return () => {
        if (!listeners.delete(listener)) return;
        if (listeners.size === 0 && appStateSubscription) {
          appStateSubscription.remove();
          appStateSubscription = null;
        }
      };
    },
  };
}
