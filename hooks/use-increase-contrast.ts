import { AccessibilityInfo } from 'react-native';

import { createAccessibilitySettingStore, useAccessibilitySetting } from './accessibility-setting';

const store = createAccessibilitySettingStore(
  () => AccessibilityInfo.isDarkerSystemColorsEnabled(),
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
