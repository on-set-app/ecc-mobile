import { AccessibilityInfo } from 'react-native';

import { readAccessibilitySetting } from '@/src/lib/accessibility-query';

import { createAccessibilitySettingStore, useAccessibilitySetting } from './accessibility-setting';

const store = createAccessibilitySettingStore(
  // Missing on the web: read as off there (src/lib/accessibility-query.ts).
  () => readAccessibilitySetting(AccessibilityInfo, 'isReduceTransparencyEnabled'),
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
