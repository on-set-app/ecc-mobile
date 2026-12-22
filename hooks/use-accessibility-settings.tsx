import { createContext, use, useMemo, type ReactNode } from 'react';

import { useIncreaseContrast } from './use-increase-contrast';
import { useReduceMotion } from './use-reduce-motion';
import { useReduceTransparency } from './use-reduce-transparency';

// =============================================================================
// The system accessibility settings the design reacts to, read ONCE at the
// root and handed down by context: every glass surface and every pressable
// part reads this instead of subscribing to the system itself, so a long
// list of rows costs one subscription per setting, not one per row.
// =============================================================================

export interface AccessibilitySettings {
  readonly reduceMotion: boolean;
  readonly reduceTransparency: boolean;
  readonly increaseContrast: boolean;
}

/** Outside the provider (never in the app): every setting off. */
const AccessibilitySettingsContext = createContext<AccessibilitySettings>({
  reduceMotion: false,
  reduceTransparency: false,
  increaseContrast: false,
});

export function AccessibilitySettingsProvider({ children }: { children: ReactNode }) {
  const reduceMotion = useReduceMotion();
  const reduceTransparency = useReduceTransparency();
  const increaseContrast = useIncreaseContrast();
  const value = useMemo(
    () => ({ reduceMotion, reduceTransparency, increaseContrast }),
    [reduceMotion, reduceTransparency, increaseContrast],
  );
  return <AccessibilitySettingsContext value={value}>{children}</AccessibilitySettingsContext>;
}

/** The live settings, from the root provider. */
export function useAccessibilitySettings(): AccessibilitySettings {
  return use(AccessibilitySettingsContext);
}
