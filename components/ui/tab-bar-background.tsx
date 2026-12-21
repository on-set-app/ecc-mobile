import { BlurView } from 'expo-blur';
import { StyleSheet, View, type ViewStyle } from 'react-native';

import { ChromeGlass, useFloatingChromeSettings } from '@/components/ui/chrome-material';
import { useTheme } from '@/src/design/theme';
import {
  tabBarBackgroundKind,
  TabBarBackgroundKinds,
  type TabBarBackgroundKind,
} from '@/src/lib/tab-bar-layout';

// =============================================================================
// TabBarBackground — what fills the floating tab bar capsule.
//   iOS 26+        Liquid Glass (ChromeGlass, components/ui/chrome-material)
//   older iOS      system chrome material blur (expo-blur)
//   Reduce Transparency, Increase Contrast, Android, web: the opaque `surface`
// The choice is src/lib/tab-bar-layout.ts on the shared floating-chrome
// rule (src/lib/floating-chrome.ts, tested); this only draws it, in the
// capsule's own shape. Glass is never clipped (it draws its edge highlight
// from its own corner radius); blur clips itself, so the bar need not clip on
// iOS, where clipping would also mask the solid capsule's shadow.
// =============================================================================

const BLUR_INTENSITY = 100;

export function useTabBarBackgroundKind(): TabBarBackgroundKind {
  return tabBarBackgroundKind(useFloatingChromeSettings());
}

export function TabBarBackground({
  kind,
  cornerRadius,
}: {
  kind: TabBarBackgroundKind;
  cornerRadius: number;
}) {
  const theme = useTheme();
  const shape: ViewStyle = { borderRadius: cornerRadius, borderCurve: 'continuous' };

  if (kind === TabBarBackgroundKinds.Glass) {
    return <ChromeGlass cornerRadius={cornerRadius} />;
  }

  if (kind === TabBarBackgroundKinds.Blur) {
    return (
      <BlurView
        style={[StyleSheet.absoluteFill, shape, { overflow: 'hidden' }]}
        tint={theme.scheme === 'dark' ? 'systemChromeMaterialDark' : 'systemChromeMaterialLight'}
        intensity={BLUR_INTENSITY}
      />
    );
  }

  // `surface`, not `bg`: the capsule floats on the canvas and has to read as
  // a separate object. Ink and secondary on surface are contrast-checked.
  return <View style={[StyleSheet.absoluteFill, shape, { backgroundColor: theme.surface }]} />;
}
