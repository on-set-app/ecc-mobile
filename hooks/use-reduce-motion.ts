import { AccessibilityInfo } from 'react-native';

import { createAccessibilitySettingStore, useAccessibilitySetting } from './accessibility-setting';

const store = createAccessibilitySettingStore(
  () => AccessibilityInfo.isReduceMotionEnabled(),
  'reduceMotionChanged',
);

/**
 * The system Reduce Motion setting, live: it follows the setting while the
 * app runs. (Reanimated's `useReducedMotion()` is read once at app start.)
 */
export function useReduceMotion(): boolean {
  return useAccessibilitySetting(store);
}
