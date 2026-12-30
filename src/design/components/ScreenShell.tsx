import { HeaderShownContext } from 'expo-router/react-navigation';
import { use } from 'react';
import { Platform, View, type ViewProps } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { screenShellKeepsBottomEdge } from '../../lib/tab-bar-layout';
import { useTheme } from '../theme';
import { useInNativeTab } from '../use-tab-bar-inset';
import { EnterView } from './EnterView';
import { NavBarInset } from './nav-bar-inset';

// =============================================================================
// ScreenShell — the ON-SET screen canvas: theme.bg + safe area + enter.
// -----------------------------------------------------------------------------
// Replaces the glass-era GlassBackdrop, which carried an ambient gradient
// wash that ON-SET does not have. Six tab screens had grown byte-identical
// private copies of this; they now share this one.
//
// `react-native-safe-area-context`'s SafeAreaView is the cross-platform
// canonical — RN's built-in is iOS-only (a no-op on Android), which is what
// let the chat header overlap the Android status bar.
//
// Every screen enters with the screen enter animation (EnterView), once, on
// mount; with Reduce Motion on it simply appears.
//
// Tab bar: the system's own (NativeTabs). By default the shell keeps its
// children ABOVE the bar — right for spinners, empty and error states. On
// iOS a tab screen whose child is a scroll view passes `underTabBar`: the
// shell drops its bottom edge and the list insets itself
// (contentInsetAdjustmentBehavior="automatic"), so rows pass beneath the
// glass. On Android NativeTabs
// insets the tab screen above the Material bar itself, so the shell never
// adds a bottom edge inside a tab there (src/lib/tab-bar-layout.ts,
// screenShellKeepsBottomEdge). Outside the tabs `underTabBar` changes nothing.
//
// Native header: on a route whose navigation bar is shown (NativeHeader) the
// bar already clears the status bar, so the shell leaves out its top edge
// (useShellEdges). Where the bar is solid (Android, iOS before 26) the page
// starts under it. On a pushed screen on iOS 26+ the bar is clear and the
// page is laid out from the top of the window: the children are laid out
// below the bar (NavBarInset), unless `underNavBar` says the child is the
// page's scroll view, which insets itself (useScrollUnderNavBar) and runs
// beneath the bar. On a tab root the bar is translucent on iOS and the list
// insets itself beneath it (contentInsetAdjustmentBehavior="automatic").
// =============================================================================

const ALL_EDGES = ['top', 'right', 'bottom', 'left'] as const;

export interface ScreenShellProps extends ViewProps {
  /** On a tab screen, let the children run beneath the tab bar; they own the inset. */
  underTabBar?: boolean;
  /**
   * Safe-area edges (default: all four). A page that
   * ends in a BottomBar leaves the bottom to the bar, which pads it itself.
   */
  edges?: readonly ('top' | 'right' | 'bottom' | 'left')[];
  /**
   * The child is the page's scroll view and takes useScrollUnderNavBar: it
   * runs beneath a clear navigation bar (iOS 26+). Otherwise the children
   * start below the bar.
   */
  underNavBar?: boolean;
}

export function ScreenShell({
  style,
  children,
  underTabBar = false,
  underNavBar = false,
  edges,
  ...rest
}: ScreenShellProps) {
  const theme = useTheme();
  const inNativeTab = useInNativeTab();
  const keepBottom = screenShellKeepsBottomEdge({ platform: Platform.OS, inNativeTab, underTabBar });
  const shellEdges = useShellEdges(
    keepBottom ? edges : (edges ?? ALL_EDGES).filter((edge) => edge !== 'bottom'),
  );

  return (
    <View style={[{ flex: 1, backgroundColor: theme.bg }, style]} {...rest}>
      <SafeAreaView style={{ flex: 1 }} edges={shellEdges}>
        <NavBarInset underNavBar={underNavBar}>
          <EnterView style={{ flex: 1 }}>{children}</EnterView>
        </NavBarInset>
      </SafeAreaView>
    </View>
  );
}

type ShellEdge = 'top' | 'right' | 'bottom' | 'left';

/** True on a route whose native navigation bar is shown (NativeHeader). */
export function useNativeHeaderShown(): boolean {
  return use(HeaderShownContext);
}

/**
 * A shell's safe-area edges: without the top one under a native bar, which
 * already clears the status bar (ScreenShell, DetailShell, ProjectPage).
 */
export function useShellEdges(edges: readonly ShellEdge[] | undefined): readonly ShellEdge[] | undefined {
  const headerShown = useNativeHeaderShown();
  if (!headerShown) return edges;
  return (edges ?? ALL_EDGES).filter((edge) => edge !== 'top');
}
