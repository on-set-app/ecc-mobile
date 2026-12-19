import { BlurView } from 'expo-blur';
import { GlassView, isGlassEffectAPIAvailable, isLiquidGlassAvailable } from 'expo-glass-effect';
import { Platform, StyleSheet, View, type ViewStyle } from 'react-native';

import { useIncreaseContrast } from '@/hooks/use-increase-contrast';
import { useReduceTransparency } from '@/hooks/use-reduce-transparency';
import { useTheme } from '@/src/design/theme';
import {
  tabBarBackgroundKind,
  TabBarBackgroundKinds,
  type TabBarBackgroundKind,
} from '@/src/lib/tab-bar-layout';

// =============================================================================
// TabBarBackground — what fills the floating tab bar capsule.
//   iOS 26+        Liquid Glass (expo-glass-effect)
//   older iOS      system chrome material blur (expo-blur)
//   Reduce Transparency, Increase Contrast, Android, web: the opaque `surface`
// The choice is src/lib/tab-bar-layout.ts (tested); this only draws it, in
// the capsule's own shape. Glass is never clipped (it draws its edge
// highlight from its own corner radius); blur clips itself, so the bar need
// not clip on iOS, where clipping would also mask the solid capsule's shadow.
// =============================================================================

const BLUR_INTENSITY = 100;

let glassAvailable: boolean | undefined;

/**
 * Both checks: the app is running the Liquid Glass design, and UIGlassEffect
 * exists (some iOS 26 betas lack it and crash). A binary without the native
 * module answers false instead of throwing.
 */
function canRenderGlass(): boolean {
  if (glassAvailable === undefined) {
    try {
      glassAvailable = isLiquidGlassAvailable() && isGlassEffectAPIAvailable();
    } catch {
      glassAvailable = false;
    }
  }
  return glassAvailable;
}

export function useTabBarBackgroundKind(): TabBarBackgroundKind {
  const reduceTransparency = useReduceTransparency();
  const increaseContrast = useIncreaseContrast();
  return tabBarBackgroundKind({
    platform: Platform.OS,
    glassAvailable: Platform.OS === 'ios' && canRenderGlass(),
    reduceTransparency,
    increaseContrast,
  });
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
    // colorScheme follows the app's own theme preference, not only the OS.
    return (
      <GlassView
        style={[StyleSheet.absoluteFill, shape]}
        glassEffectStyle="regular"
        colorScheme={theme.scheme}
      />
    );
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
