import { AccessibilityInfo } from 'react-native';

import { createAccessibilitySettingStore, useAccessibilitySetting } from './accessibility-setting';

const store = createAccessibilitySettingStore(
  () => AccessibilityInfo.isReduceTransparencyEnabled(),
  'reduceTransparencyChanged',
);

/**
 * The iOS "Reduce Transparency" accessibility setting, live. Queried at
 * module load and cached, so the first render already has the real value in
 * all but a cold start that beats the query. Always false on Android.
 */
export function useReduceTransparency(): boolean {
  return useAccessibilitySetting(store);
}
