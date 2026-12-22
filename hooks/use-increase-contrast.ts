import { AccessibilityInfo } from 'react-native';

import { readAccessibilitySetting } from '@/src/lib/accessibility-query';

import { createAccessibilitySettingStore, useAccessibilitySetting } from './accessibility-setting';

const store = createAccessibilitySettingStore(
  // Missing on the web: read as off there (src/lib/accessibility-query.ts).
  () => readAccessibilitySetting(AccessibilityInfo, 'isDarkerSystemColorsEnabled'),
  'darkerSystemColorsChanged',
);

/**
 * The iOS "Increase Contrast" accessibility setting (UIKit's darker system
 * colors), live. Queried at module load and cached like Reduce Transparency.
 * Always false on Android (RN resolves false and the event never fires).
 */
export function useIncreaseContrast(): boolean {
  return useAccessibilitySetting(store);
}
