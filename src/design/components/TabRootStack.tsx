import { Stack } from 'expo-router';

import { useTheme } from '../theme';
import { useNativeHeaderStyle } from './native-header-style';

// =============================================================================
// TabRootStack — each tab's own stack, holding only the tab's root screen,
// so the root has the platform's navigation bar (DESIGN.md, Navigation
// rules): app/(tabs)/<tab>/_layout.tsx renders it, the screen is
// <tab>/index.tsx and sets its title and items with NativeHeader. The URL
// stays /<tab>. Screens pushed from a tab open on the root stack, over the
// tab bar.
//
//   - `largeTitle` (default): on iOS the large title, collapsing into the bar
//     as the list scrolls. The screen's list takes
//     contentInsetAdjustmentBehavior="automatic", so it runs beneath the bar
//     and the tab bar and UIKit insets it for both, and sits in TabRootScroll,
//     which names it to the screen as the scroll view the bar follows: the
//     title is inset for its full height at rest and collapses on scroll only
//     then.
//   - `compact`: the compact title in a bar that stays opaque in the canvas
//     colour (the `pinned` look), for a tab whose search field and filters
//     stay pinned above the list (Messages).
// Android: the solid Material header with the compact title either way.
// =============================================================================

export function TabRootStack({ title = 'largeTitle' }: { title?: 'largeTitle' | 'compact' }) {
  const theme = useTheme();
  const style = useNativeHeaderStyle(title === 'largeTitle' ? 'tabRoot' : 'pinned');
  return <Stack screenOptions={{ ...style, contentStyle: { backgroundColor: theme.bg } }} />;
}
