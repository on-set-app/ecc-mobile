import { useSyncExternalStore } from 'react';

import { motionAllowed } from '@/src/lib/motion';
import {
  getMotionEffects,
  subscribeMotionEffects,
} from '@/src/store/motion-effects';

import { useAccessibilitySettings } from './use-accessibility-settings';

/** The in-app Motion effects switch, live. */
export function useMotionEffectsSwitch(): boolean {
  return useSyncExternalStore(subscribeMotionEffects, getMotionEffects, getMotionEffects);
}

/**
 * Whether decorative motion runs now: the system Reduce Motion setting is
 * off and the Motion effects switch is on (src/lib/motion.ts).
 */
export function useMotionAllowed(): boolean {
  const { reduceMotion } = useAccessibilitySettings();
  const motionEffects = useMotionEffectsSwitch();
  return motionAllowed({ reduceMotion, motionEffects });
}
