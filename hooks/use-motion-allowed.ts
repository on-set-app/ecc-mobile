import { motionAllowed } from '@/src/lib/motion';

import { useAccessibilitySettings } from './use-accessibility-settings';

/**
 * Whether decorative motion runs now: only the system Reduce Motion setting
 * decides (src/lib/motion.ts). Read from the root accessibility provider.
 */
export function useMotionAllowed(): boolean {
  const { reduceMotion } = useAccessibilitySettings();
  return motionAllowed({ reduceMotion });
}
