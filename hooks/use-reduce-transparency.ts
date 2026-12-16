import { useEffect, useState } from 'react';
import { AccessibilityInfo } from 'react-native';

const REDUCE_TRANSPARENCY_CHANGED = 'reduceTransparencyChanged';

/**
 * The iOS "Reduce Transparency" accessibility setting, live. Always false on
 * Android, which has no such setting (the promise resolves false there).
 */
export function useReduceTransparency(): boolean {
  const [enabled, setEnabled] = useState(false);

  useEffect(() => {
    let active = true;
    AccessibilityInfo.isReduceTransparencyEnabled()
      .then((value) => {
        if (active) setEnabled(value);
      })
      .catch(() => {
        // Unknown: keep the default look.
      });
    const subscription = AccessibilityInfo.addEventListener(
      REDUCE_TRANSPARENCY_CHANGED,
      setEnabled,
    );
    return () => {
      active = false;
      subscription.remove();
    };
  }, []);

  return enabled;
}
