import { Tabs } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useIsFocused } from 'expo-router/react-navigation';
import { useEffect } from 'react';
import { Platform, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { TabBar, type TabBarItem } from '@/src/design/components/TabBar';
import { useToastBottomBar } from '@/src/design/components/ToastProvider';
import { useRouteGuard } from '@/src/lib/route-guard';
import {
  floatingTabBarFrame,
  PRODUCER_TAB_ROUTES,
  TabBarLabelsByRole,
  TALENT_TAB_ROUTES,
  tabBarFloats,
} from '@/src/lib/tab-bar-layout';
import { Roles } from '@/src/shared/enums';
import { useSession } from '@/src/store/session';

// =============================================================================
// Tab shell — the information architecture:
//   Talent:   Today · Roles · Messages · Profile
//   Producer: Projects · Talent · Messages · Account
// The talent's applications list is My applications (app/my-applications),
// reached from Roles; /(tabs)/applications redirects there.
//
// The bar is our own TabBar (src/design/components/TabBar.tsx): a floating
// glass capsule with a lens that slides to the selected tab, on its solid twin
// wherever glass is not drawn (DESIGN.md, Materials). Geometry is
// src/lib/tab-bar-layout.ts (tested). It floats over the screens on iOS and
// Android, so every tab screen leaves room with useTabBarInset(); web docks it.
//
// Every route stays REGISTERED: the bar draws only its role's tabs, so the
// others stay reachable and every stored Notification.actionRoute keeps
// resolving (/(tabs)/applications, /(tabs)/bookings and /(tabs)/index are
// redirects).
//
// Why not NativeTabs: in this expo-router version a hidden native tab cannot
// be navigated to at all, which would break those stored routes and the
// role-dependent bars, and the native bar has no lens.
// =============================================================================

export default function TabLayout() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const { width: windowWidth } = useWindowDimensions();
  const session = useSession();
  // Q2.5 (T-11): the tab shell is the widest authed surface in the app, so
  // the guard sits on the layout rather than on every screen.
  const access = useRouteGuard();
  const isProducer =
    session.status === 'signed-in' && session.pair.user.role === Roles.PRODUCER;
  const frame = floatingTabBarFrame({
    windowWidth,
    safeAreaBottom: insets.bottom,
    safeAreaLeft: insets.left,
    safeAreaRight: insets.right,
  });

  // The toast host sits above the floating capsule on the tab screens, through
  // the same registry BottomBar uses. Not while a pushed screen or modal
  // covers the tabs (the layout is then unfocused in the root stack).
  const reportBottomBar = useToastBottomBar();
  const tabsFocused = useIsFocused();
  const toastClearance =
    tabBarFloats(Platform.OS) && tabsFocused ? frame.bottom + frame.height : null;
  useEffect(() => {
    reportBottomBar(toastClearance);
    return () => reportBottomBar(null);
  }, [reportBottomBar, toastClearance]);

  if (access.kind !== 'allow') return null;

  const item = (route: TabBarItem['route'], key: string): TabBarItem => ({
    route,
    label: t(key),
    accessibilityLabel: t(key),
  });
  const role = isProducer ? 'producer' : 'talent';
  const routes = isProducer ? PRODUCER_TAB_ROUTES : TALENT_TAB_ROUTES;
  const items: readonly TabBarItem[] = routes.map((route, i) =>
    item(route, TabBarLabelsByRole[role][i]),
  );

  return (
    <Tabs
      screenOptions={{ headerShown: false }}
      tabBar={(props) => <TabBar {...props} items={items} />}
    >
      <Tabs.Screen name="hub" options={{ title: t('tabs.today') }} />
      <Tabs.Screen name="projects" options={{ title: t('tabs.projects') }} />
      {/* Talent "Roles". The ROUTE stays `explore`: stored notification
          routes point at /(tabs)/explore. */}
      <Tabs.Screen name="explore" options={{ title: t('tabs.roles') }} />
      {/* Producer "Talent" (talent search). Route stays `discover`. */}
      <Tabs.Screen name="discover" options={{ title: t('tabs.talent') }} />
      <Tabs.Screen name="messages" options={{ title: t('tabs.messagesTab') }} />
      {/* Me lives at /me so a reload or deep link keeps you there — `/` is
          the root gate (app/index.tsx). */}
      <Tabs.Screen
        name="me"
        options={{ title: isProducer ? t('tabs.account') : t('tabs.profileTab') }}
      />
      {/* Redirects, registered so stored routes resolve; never in the bar. */}
      <Tabs.Screen name="applications" options={{ title: t('applications.myTitle') }} />
      <Tabs.Screen name="bookings" options={{ title: t('tabs.projects') }} />
      <Tabs.Screen name="index" options={{ title: t('tabs.profileTab') }} />
    </Tabs>
  );
}
