import { useRoute } from 'expo-router';
import { useNavigationState } from 'expo-router/react-navigation';
import { type ColorValue } from 'react-native';

import { AnimatedIcon } from '@/src/design/components/AnimatedIcon';
import { isTabSelected } from '@/src/lib/icon-motion';
import { tabIconName, type TabIconRoute } from '@/src/lib/tab-icons';

// =============================================================================
// TabBarIcon — a tab's symbol, with the select effect from
// docs/design/motion-guideline.md.
// -----------------------------------------------------------------------------
// The navigator draws every tab icon TWICE, stacked: an "active" layer
// (focused: true, ink) and an "inactive" layer (focused: false, secondary),
// and flips their opacity. So `focused` here says which layer this is, never
// whether the tab is selected.
//
// The real selection is read from the TAB NAVIGATOR's state (its focused
// route key against this item's route key). Not useIsFocused(): screen focus
// also drops and returns when a pushed screen or modal covers the tabs, which
// would bounce the icon though no tab was selected. Inside a bar item,
// useNavigationState is the tabs' own state (the bar renders inside the tab
// navigator's content) and useRoute is the item's tab route (BottomTabBar
// wraps each item in a NavigationProvider).
//
// Only the active layer moves, once, on the unselected → selected edge: its
// trigger is the selection, while the inactive layer's stays off. The effect
// itself is the shared AnimatedIcon.
// =============================================================================

export function TabBarIcon({
  route,
  focused,
  color,
  size,
}: {
  route: TabIconRoute;
  /** Which of the navigator's two stacked layers this is. */
  focused: boolean;
  color: ColorValue;
  size: number;
}) {
  const routeKey = useRoute().key;
  const focusedRouteKey = useNavigationState((state) => state.routes[state.index]?.key);
  const selected = isTabSelected({ focusedRouteKey, routeKey });

  return (
    <AnimatedIcon
      trigger={focused && selected}
      symbol={{ name: tabIconName(route, focused), size, color }}
    />
  );
}
