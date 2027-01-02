import type { ReactElement } from 'react';
import { Platform, StyleSheet } from 'react-native';

import { NativeNavBarScrollView } from '../../../modules/nav-bar-scroll';
import { namesTabRootList } from '../tab-root-scroll';
import { useInNativeTab } from '../use-in-native-tab';

// =============================================================================
// TabRootScroll — wraps a tab root's list (its ScrollView or FlatList, the
// only child) so the large title follows it (DESIGN.md, Navigation rules).
//
// iOS: the large title is inset for its full height at rest and collapses
// into the bar as the list scrolls only while the screen's navigation bar
// follows the list's scroll view. UIKit finds that scroll view by itself only
// when it is in the screen's first views as the screen appears; a tab root's
// list sits several views down (ScreenShell) and often mounts later (the
// list after a spinner, another segment's list), and on iOS 26 the bar then
// followed nothing: the title stayed expanded, drawn over a page inset only
// for the compact bar. The native view (modules/nav-bar-scroll) names the
// list to the screen every time it is mounted, so any list, mounted at any
// time, is the one the bar follows. The list keeps
// contentInsetAdjustmentBehavior="automatic".
//
// Elsewhere (Android, a pushed screen, a binary without the native view)
// the list renders as it is (src/design/tab-root-scroll.ts).
// =============================================================================

export function TabRootScroll({ children }: { children: ReactElement }) {
  const inNativeTab = useInNativeTab();
  const View = NativeNavBarScrollView;
  if (View === null || !namesTabRootList({ platform: Platform.OS, inNativeTab, hasNativeView: true })) {
    return children;
  }
  return <View style={styles.fill}>{children}</View>;
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
});
