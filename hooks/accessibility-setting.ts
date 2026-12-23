import { useSyncExternalStore } from 'react';
import { AccessibilityInfo } from 'react-native';

// =============================================================================
// A live boolean accessibility setting (Reduce Motion, Reduce Transparency,
// Increase Contrast).
// -----------------------------------------------------------------------------
// One store per setting, at module scope: the system is queried once, when
// the module first loads (app start, long before the tab bar mounts), and the
// answer is cached, so a component that mounts later reads the real value on
// its first render instead of a default that flips a frame later. The change
// event keeps the cache live.
// =============================================================================

type SettingEvent = 'reduceMotionChanged' | 'reduceTransparencyChanged' | 'darkerSystemColorsChanged';

export interface AccessibilitySettingStore {
  readonly subscribe: (onChange: () => void) => () => void;
  readonly getSnapshot: () => boolean;
}

export function createAccessibilitySettingStore(
  query: () => Promise<boolean>,
  event: SettingEvent,
): AccessibilitySettingStore {
  let value = false;
  const listeners = new Set<() => void>();

  const set = (next: boolean) => {
    if (next === value) return;
    value = next;
    listeners.forEach((listener) => listener());
  };

  try {
    query()
      .then(set)
      .catch(() => {
        // Unknown: keep the default (setting off).
      });
    // App-lifetime subscription; the store is never torn down. The web
    // ignores events it does not know; nothing here may stop the app loading.
    AccessibilityInfo.addEventListener(event, set);
  } catch {
    // Unknown: keep the default (setting off).
  }

  return {
    subscribe: (onChange) => {
      listeners.add(onChange);
      return () => {
        listeners.delete(onChange);
      };
    },
    getSnapshot: () => value,
  };
}

export function useAccessibilitySetting(store: AccessibilitySettingStore): boolean {
  return useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot);
}
