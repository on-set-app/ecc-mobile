import { NavigationContext } from 'expo-router/react-navigation';
import { use } from 'react';

// =============================================================================
// useInNativeTab — whether a screen sits in the system tab bar's navigator.
// -----------------------------------------------------------------------------
// The bar is the native one (NativeTabs, app/(tabs)/_layout.tsx) and nothing
// pads for it by hand: a tab root's list takes
// contentInsetAdjustmentBehavior="automatic" on iOS, and Android insets the
// whole tab screen above the bar. ScreenShell asks this to decide its bottom
// safe-area edge (src/lib/tab-bar-layout.ts, screenShellKeepsBottomEdge).
// =============================================================================

/**
 * True on a tab's root screen, false on a pushed screen. The root sits in
 * its tab's own stack (TabRootStack), whose parent is the tab navigator
 * (NativeTabs keeps `tab` state); a retired tab route sits in it directly.
 */
export function useInNativeTab(): boolean {
  // The context, not `useNavigation`: that throws outside a navigator, and
  // shared views (ScreenShell) must not.
  const navigation = use(NavigationContext);
  if (!navigation) return false;
  if (navigation.getState()?.type === 'tab') return true;
  return navigation.getParent()?.getState()?.type === 'tab';
}
