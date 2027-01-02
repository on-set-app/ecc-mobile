import { useSegments } from 'expo-router';
import { NativeTabs } from 'expo-router/native-tabs';
import { useIsFocused } from 'expo-router/react-navigation';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useToastBottomBar } from '@/src/design/components/ToastProvider';
import { useTheme } from '@/src/design/theme';
import { fontFamilyFor } from '@/src/design/tokens';
import { useLayoutDirection } from '@/src/i18n/layout-direction-context';
import { tabBadgeCount, tabBadgeValue } from '@/src/lib/badges';
import { useRouteGuard } from '@/src/lib/route-guard';
import { nativeTabBarClearance, TAB_SYMBOLS, tabsForRole } from '@/src/lib/tab-bar-layout';
import { Roles } from '@/src/shared/enums';
import { refreshBadges, useBadges } from '@/src/store/badges';
import { useSession } from '@/src/store/session';

// =============================================================================
// Tab shell — the information architecture:
//   Talent:   Today · Roles · Messages · Profile
//   Producer: Projects · Talent · Messages · Account
//
// The bar is the platform's own (expo-router NativeTabs): the system's
// Liquid Glass tab bar on iOS 26+, the translucent bar before it, the
// Material bottom navigation bar on Android (solid). Only the signed-in
// role's four tabs get a Trigger; the bar is rebuilt when the role changes.
// Symbols, labels and the toast clearance are src/lib/tab-bar-layout.ts.
//
// Routes in this folder with no Trigger (the other role's tabs, and the
// retired /(tabs)/applications, /(tabs)/bookings and /(tabs)/index) are
// still registered, but NativeTabs never shows them: navigating to one
// replaces it with the role's first tab. Stored notification routes that
// name them are rewritten before they are opened (src/lib/notice-route.ts),
// so they still land where they did.
//
// My applications, Saved roles, Saved talent and Notifications are root
// stack screens pushed over the tabs: like any iOS push, they cover the
// bar, and Back returns to the tab.
//
// Each tab is its own stack (app/(tabs)/<tab>/_layout.tsx, TabRootStack),
// so its root has the platform's navigation bar and, on iOS, the large
// title. The URLs stay /<tab>.
//
// Insets: on iOS each tab screen's safe area includes the bar. The system
// is kept from changing scroll views' insets on its own
// (`disableAutomaticContentInsets`); a tab root's list asks for them itself
// (contentInsetAdjustmentBehavior="automatic"), for both bars at once, and
// is wrapped in TabRootScroll, so its tab's navigation bar follows it (the
// large title's inset at rest and its collapse on scroll).
// Android insets the tab screens itself.
//
// Direction: native stays left-to-right (src/i18n/direction.ts), so the bar
// is told the app's direction and mirrors for Arabic.
//
// Counts: the system's own badge on a tab (src/lib/badges.ts, read by
// src/store/badges.ts): Today = offers waiting, Roles = new invitations,
// Messages = unread chats for the talent; Projects = new applicants and
// Messages for the producer; never on Profile, Talent or Account. Nothing
// for 0, "99+" above 99, never animated. The screen reader hears it from
// the system (VoiceOver reads a tab's badge, TalkBack the Material badge's
// description), so the tab's own label stays its name (e2e taps it). The
// counts read again on every tab change and when the tabs show again after
// a pushed screen. Badge colour: the system's red on iOS, where only the
// fill can be set and white on the gold fill would not be legible; the gold
// unread pill with its dark ink on Android, where both can (DESIGN.md:
// unread is gold).
// =============================================================================

export default function TabLayout() {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  // The app's own faces on the labels: Inter in English, Plex Sans Arabic in
  // Arabic (fontFamily only: each weight is its own face).
  const labelFont = fontFamilyFor(i18n.language === 'en' ? 'en' : 'ar', '500');
  const insets = useSafeAreaInsets();
  const direction = useLayoutDirection();
  const session = useSession();
  // Q2.5 (T-11): the tab shell is the widest authed surface in the app, so
  // the guard sits on the layout rather than on every screen.
  const access = useRouteGuard();
  const isProducer =
    session.status === 'signed-in' && session.pair.user.role === Roles.PRODUCER;
  const role = isProducer ? 'producer' : 'talent';

  // The toast host sits above the native bar on the tab screens, through
  // the same registry BottomBar uses. Not while a pushed screen or modal
  // covers the tabs (the layout is then unfocused in the root stack).
  const reportBottomBar = useToastBottomBar();
  const tabsFocused = useIsFocused();
  const badges = useBadges();
  // The route path: it changes with the tab (and with pushes inside it).
  const currentTab = useSegments().join('/');
  useEffect(() => {
    if (tabsFocused) void refreshBadges();
  }, [tabsFocused, currentTab]);
  const toastClearance = tabsFocused ? nativeTabBarClearance(Platform.OS, insets.bottom) : null;
  useEffect(() => {
    reportBottomBar(toastClearance);
    return () => reportBottomBar(null);
  }, [reportBottomBar, toastClearance]);

  if (access.kind !== 'allow') return null;

  return (
    <NativeTabs
      tintColor={theme.accentText}
      iconColor={{ default: theme.text.secondary, selected: theme.accentText }}
      labelStyle={{
        default: { color: theme.text.secondary, fontFamily: labelFont },
        selected: { color: theme.accentText, fontFamily: labelFont },
      }}
      // Android and iOS before 26; iOS 26 draws its own glass.
      backgroundColor={theme.surface}
      indicatorColor={theme.accentSoft}
      rippleColor={theme.ripple}
      badgeBackgroundColor={Platform.OS === 'android' ? theme.unread : undefined}
      badgeTextColor={theme.unreadInk}
      unstable_nativeProps={{ direction }}
    >
      {tabsForRole(role).map(({ route, labelKey }) => {
        const symbol = TAB_SYMBOLS[route];
        const label = t(labelKey);
        const badge = tabBadgeValue(tabBadgeCount(route, role, badges), Platform.OS);
        return (
          <NativeTabs.Trigger
            key={route}
            name={route}
            accessibilityLabel={label}
            // iOS: a tab root's list asks UIKit for its insets itself.
            disableAutomaticContentInsets={Platform.OS === 'ios'}
          >
            <NativeTabs.Trigger.Icon sf={symbol.sf} md={symbol.md} />
            <NativeTabs.Trigger.Label>{label}</NativeTabs.Trigger.Label>
            <NativeTabs.Trigger.Badge hidden={badge === null}>{badge ?? undefined}</NativeTabs.Trigger.Badge>
          </NativeTabs.Trigger>
        );
      })}
    </NativeTabs>
  );
}
