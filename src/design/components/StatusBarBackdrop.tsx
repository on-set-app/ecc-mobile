import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { FLOATING_CHROME_LAYER } from '../../lib/floating-chrome';
import { useTheme } from '../theme';

// =============================================================================
// StatusBarBackdrop — a solid `bg` strip behind the status bar for screens
// that hide the navigation bar and float round buttons over their content
// (detail screens, the profile hero). Edge to edge on both platforms, so
// scrolled content never shows under the clock.
//
// Solid page chrome, not glass. Render it, then the floating top row, as the
// FIRST children of the screen's root view, so screen readers reach Back
// first; both sit on FLOATING_CHROME_LAYER above the scroll content. The
// strip is hidden from accessibility and lets touches through.
// =============================================================================

export function StatusBarBackdrop() {
  const theme = useTheme();
  const { top } = useSafeAreaInsets();
  if (top <= 0) return null;
  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{
        position: 'absolute',
        top: 0,
        start: 0,
        end: 0,
        height: top,
        backgroundColor: theme.bg,
        zIndex: FLOATING_CHROME_LAYER,
        elevation: FLOATING_CHROME_LAYER,
      }}
    />
  );
}
