import { HeaderHeightContext, HeaderShownContext } from 'expo-router/react-navigation';
import { use, type ReactNode } from 'react';
import type { ScrollViewProps } from 'react-native';
import { SafeAreaView as BarSafeAreaView } from 'react-native-screens/experimental';

import { systemBarsAreGlass } from '@/components/ui/chrome-material';

import { useInNativeTab } from '../use-in-native-tab';

// =============================================================================
// The clear navigation bar of a pushed screen on iOS 26+ (DESIGN.md,
// Navigation rules; useNativeHeaderStyle).
//
// There the bar has no background of its own: the screen is laid out from
// the top of the window and the page scrolls beneath the bar, which the
// system blurs with its scroll-edge effect. Two pieces keep the page right:
//
//   - The page's main scroll view takes `useScrollUnderNavBar()` (spread on
//     it): contentInsetAdjustmentBehavior="automatic", so UIKit insets its
//     content by the bar and the page STARTS below the bar at rest.
//   - The page wrapper (ScreenShell, DetailShell, ProjectPage, SettingsPage)
//     draws its body in NavBarInset: a body that does not inset itself (a
//     spinner, an error, a form that is not a scroll view) is laid out below
//     the bar, by the screen's own safe area, which includes the bar. Its
//     `underNavBar` prop says the body is that scroll view: then nothing is
//     added and the scroll view runs beneath the bar.
//
// Everywhere else (Android, iOS before 26, a tab root, a modal) the bar is
// solid, the page starts below it as before, and both pieces add nothing.
// =============================================================================

/** True on a pushed screen whose native bar is clear (iOS 26+). */
export function useClearNavBar(): boolean {
  const headerShown = use(HeaderShownContext);
  const inNativeTab = useInNativeTab();
  // A tab root keeps its own model (TabRootStack): its list already runs
  // beneath the bar, and Messages' pinned search keeps the solid bar.
  return headerShown && !inNativeTab && systemBarsAreGlass();
}

const UNDER_BAR: Pick<ScrollViewProps, 'contentInsetAdjustmentBehavior'> = {
  contentInsetAdjustmentBehavior: 'automatic',
};
const AS_BEFORE: Pick<ScrollViewProps, 'contentInsetAdjustmentBehavior'> = {};

/**
 * Props for a page's main scroll view, spread on it: under a clear bar UIKit
 * insets the content by the bar (it starts below the bar and scrolls beneath
 * it); elsewhere nothing changes. Pair it with the wrapper's `underNavBar`.
 */
export function useScrollUnderNavBar(): Pick<ScrollViewProps, 'contentInsetAdjustmentBehavior'> {
  return useClearNavBar() ? UNDER_BAR : AS_BEFORE;
}

/**
 * The height a clear bar covers at the top of the page (status bar and bar),
 * 0 where the page starts below a solid bar. For a scroll view that must
 * know which part of it the bar hides (KeyboardScrollView's reveal).
 */
export function useClearNavBarHeight(): number {
  const clear = useClearNavBar();
  const headerHeight = use(HeaderHeightContext);
  return clear ? (headerHeight ?? 0) : 0;
}

/**
 * A page wrapper's body. Under a clear bar it is laid out below the bar
 * (the screen's safe area, which includes the bar), unless `underNavBar`:
 * the body is a scroll view that insets itself (useScrollUnderNavBar).
 */
export function NavBarInset({ underNavBar = false, children }: { underNavBar?: boolean; children: ReactNode }) {
  const clear = useClearNavBar();
  if (!clear) return children;
  // Rendered whatever `underNavBar` says, so switching from a spinner to the
  // list does not remount the page.
  return <BarSafeAreaView edges={{ top: !underNavBar }}>{children}</BarSafeAreaView>;
}
