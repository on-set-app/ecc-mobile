import { NavigationContext } from 'expo-router/react-navigation';
import { use, useMemo } from 'react';
import { Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { nativeTabContentInset } from '@/src/lib/tab-bar-layout';

// =============================================================================
// useTabBarInset — how much of a tab screen the system tab bar covers.
// -----------------------------------------------------------------------------
// The bar is the native one (NativeTabs, app/(tabs)/_layout.tsx). A tab
// screen whose list runs beneath it (ScreenShell `underTabBar`) pads its
// scroll content by `overlap`:
//
//   const tabBar = useTabBarInset();
//   <ScrollView
//     contentContainerStyle={{ paddingBottom: space[16] + tabBar.overlap }}
//     scrollIndicatorInsets={tabBar.scrollIndicatorInsets}
//   />
//
// iOS: 0. The tab root's list sits beneath the tab's navigation bar too, so
// it takes contentInsetAdjustmentBehavior="automatic" and UIKit insets it
// for both bars (src/lib/tab-bar-layout.ts, nativeTabContentInset). Android
// insets the whole tab screen above the bar itself, so `overlap` is 0 there,
// as it is on web and on any screen outside the tabs. The hook stays the
// one place a tab screen asks.
// =============================================================================

export interface TabBarInsetProps {
  /** Bottom space the bar covers; 0 where nothing needs adding. */
  readonly overlap: number;
  /** Pass straight to a ScrollView / FlatList / SectionList. */
  readonly scrollIndicatorInsets: { bottom: number } | undefined;
}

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

export function useTabBarInset(): TabBarInsetProps {
  const inNativeTab = useInNativeTab();
  const { bottom: safeAreaBottom } = useSafeAreaInsets();
  return useMemo(
    () => ({
      overlap: nativeTabContentInset({ platform: Platform.OS, inNativeTab, safeAreaBottom }),
      scrollIndicatorInsets: undefined,
    }),
    [inNativeTab, safeAreaBottom],
  );
}
