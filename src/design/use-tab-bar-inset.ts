import { BottomTabBarHeightContext } from 'expo-router/js-tabs';
import { useContext, useMemo } from 'react';
import { Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { tabBarInset } from '@/src/lib/tab-bar-layout';

// =============================================================================
// useTabBarInset — how much of a tab screen the tab bar covers.
// -----------------------------------------------------------------------------
// On iOS the bar floats over the screens (glass / blur), so content scrolls
// beneath it and every tab screen has to leave room at its end:
//
//   const tabBar = useTabBarInset();
//   <ScrollView
//     contentContainerStyle={{ paddingBottom: space[16] + tabBar.overlap }}
//     scrollIndicatorInsets={tabBar.scrollIndicatorInsets}
//   />
//
// A screen that does not scroll pads its own bottom by `overlap` instead
// (ScreenShell does this unless told `underTabBar`).
//
// On Android and web, and on any screen outside the tab navigator, the bar
// covers nothing: `overlap` is 0 and `scrollIndicatorInsets` is undefined, so
// the same code is a no-op there.
// =============================================================================

export interface TabBarInsetProps {
  /** Bottom space the bar covers; 0 where it does not float. */
  readonly overlap: number;
  /** Pass straight to a ScrollView / FlatList / SectionList. */
  readonly scrollIndicatorInsets: { bottom: number } | undefined;
}

export function useTabBarInset(): TabBarInsetProps {
  // The context, not `useBottomTabBarHeight`: that hook throws outside the
  // tab navigator, and shared views (TapesView, ScreenShell) must not.
  const tabBarHeight = useContext(BottomTabBarHeightContext);
  const { bottom: safeAreaBottom } = useSafeAreaInsets();

  return useMemo(() => {
    const inset = tabBarInset({ platform: Platform.OS, tabBarHeight, safeAreaBottom });
    return {
      overlap: inset.overlap,
      scrollIndicatorInsets:
        inset.overlap > 0 ? { bottom: inset.scrollIndicatorBottom } : undefined,
    };
  }, [tabBarHeight, safeAreaBottom]);
}
