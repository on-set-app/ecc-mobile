import { BlurView } from 'expo-blur';
import { GlassView, isGlassEffectAPIAvailable, isLiquidGlassAvailable } from 'expo-glass-effect';
import { Platform, StyleSheet, View } from 'react-native';

import { useReduceTransparency } from '@/hooks/use-reduce-transparency';
import { useTheme } from '@/src/design/theme';
import {
  tabBarBackgroundKind,
  TabBarBackgroundKinds,
  type TabBarBackgroundKind,
} from '@/src/lib/tab-bar-layout';

// =============================================================================
// TabBarBackground — what sits behind the tab bar's icons and labels.
//   iOS 26+        Liquid Glass (expo-glass-effect)
//   older iOS      system chrome material blur (expo-blur)
//   Reduce Transparency, Android, web: the opaque canvas
// The choice is src/lib/tab-bar-layout.ts (tested); this only draws it.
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
  return tabBarBackgroundKind({
    platform: Platform.OS,
    glassAvailable: Platform.OS === 'ios' && canRenderGlass(),
    reduceTransparency,
  });
}

export function TabBarBackground({ kind }: { kind: TabBarBackgroundKind }) {
  const theme = useTheme();

  if (kind === TabBarBackgroundKinds.Glass) {
    // colorScheme follows the app's own theme preference, not only the OS.
    return (
      <GlassView
        style={StyleSheet.absoluteFill}
        glassEffectStyle="regular"
        colorScheme={theme.scheme}
      />
    );
  }

  if (kind === TabBarBackgroundKinds.Blur) {
    return (
      <BlurView
        style={StyleSheet.absoluteFill}
        tint={theme.scheme === 'dark' ? 'systemChromeMaterialDark' : 'systemChromeMaterialLight'}
        intensity={BLUR_INTENSITY}
      />
    );
  }

  return <View style={[StyleSheet.absoluteFill, { backgroundColor: theme.bg }]} />;
}
