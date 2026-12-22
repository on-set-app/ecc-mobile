import { useIsFocused, useRouter } from 'expo-router';
import { BottomTabBarHeightContext } from 'expo-router/js-tabs';
import { useEffect, useState, type ReactElement, type ReactNode } from 'react';
import { Platform, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { TabBarCapsule, type TabBarEntry } from '@/src/design/components/TabBar';
import { useToastBottomBar } from '@/src/design/components/ToastProvider';
import {
  FLOATING_TAB_BAR_HEIGHT,
  floatingTabBarFrame,
  navScreenParentTab,
  tabBarFloats,
} from '@/src/lib/tab-bar-layout';
import { useSession } from '@/src/store/session';

import { useTabBarItems } from './use-tab-bar-items';

// =============================================================================
// NavScreenTabBar — the tab bar on the screens one step in from a tab
// (DESIGN.md, Navigation): My applications and Saved roles (lens on Roles),
// Saved talent (lens on Talent) and Notifications (lens on Today, or on
// Projects for a producer).
// -----------------------------------------------------------------------------
// These stay ordinary routes of the root stack, so their URLs, deep links,
// stored notification routes, Back and the edge swipe are exactly as they
// were. The root stack's `screenLayout` wraps every screen in
// NavScreenLayout, which draws the same capsule (TabBarCapsule) over the
// screens in NAV_SCREEN_PARENT_TABS and gives them the tab bar height through
// the navigator's own context, so ScreenShell, useTabBarInset and the dock
// leave room for it as on a tab screen.
//
// A tap on a tab goes back to the tab screen under this one (POP_TO), or
// replaces this screen with the tab when it was opened on its own (a deep
// link or a notification). The parent tab's press goes back to it too.
// =============================================================================

export function NavScreenLayout({ routeName, children }: { routeName: string; children: ReactElement }) {
  const session = useSession();
  const { role } = useTabBarItems();
  const parent = session.status === 'signed-in' ? navScreenParentTab(routeName, role) : null;
  if (!parent) return children;
  return <NavScreenFrame parent={parent}>{children}</NavScreenFrame>;
}

function NavScreenFrame({ parent, children }: { parent: string; children: ReactNode }) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width: windowWidth } = useWindowDimensions();
  const { items } = useTabBarItems();
  const floats = tabBarFloats(Platform.OS);
  const [measured, setMeasured] = useState<number | undefined>(undefined);
  const frame = floatingTabBarFrame({
    windowWidth,
    safeAreaBottom: insets.bottom,
    safeAreaLeft: insets.left,
    safeAreaRight: insets.right,
  });

  // The toast host sits above the capsule while this screen is in front, as
  // on the tab screens.
  const reportBottomBar = useToastBottomBar();
  const focused = useIsFocused();
  const toastClearance = floats && focused ? frame.bottom + frame.height : null;
  useEffect(() => {
    reportBottomBar(toastClearance);
    return () => reportBottomBar(null);
  }, [reportBottomBar, toastClearance]);

  const entries: TabBarEntry[] = items.map((item) => ({
    ...item,
    key: item.route,
    selected: item.route === parent,
    onPress: () => router.dismissTo(`/(tabs)/${item.route}` as never),
  }));

  const bar = (
    <TabBarCapsule
      entries={entries}
      safeAreaBottom={insets.bottom}
      safeAreaLeft={insets.left}
      safeAreaRight={insets.right}
      onHeightChange={setMeasured}
    />
  );

  // Where the bar floats, the screen runs beneath it and reads its height
  // from the tab navigator's context; on web it docks below the screen.
  return (
    <BottomTabBarHeightContext.Provider value={floats ? (measured ?? FLOATING_TAB_BAR_HEIGHT) : undefined}>
      <View style={{ flex: 1 }}>
        <View style={{ flex: 1 }}>{children}</View>
        {bar}
      </View>
    </BottomTabBarHeightContext.Provider>
  );
}
