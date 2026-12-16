import { Tabs } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Platform, StyleSheet, Text as RNText } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { HapticTab } from '@/components/haptic-tab';
import { TabBarBackground, useTabBarBackgroundKind } from '@/components/ui/tab-bar-background';
import { TabBarIcon } from '@/components/ui/tab-bar-icon';
import { useTheme } from '@/src/design/theme';
import { fontFamilyFor, typography } from '@/src/design/tokens';
import { useRouteGuard } from '@/src/lib/route-guard';
import { tabBarFloats, tabBarHasHairline } from '@/src/lib/tab-bar-layout';
import { Roles } from '@/src/shared/enums';
import { useSession } from '@/src/store/session';

// Caption 12 is the tab-label style (DS). The navigator's own label box was
// sized to the font size, which clipped Plex Arabic marks, so the label is
// our own element with an explicit line box.
const TAB_LABEL = typography.scale.caption;
const TAB_ICON_SIZE = 24;
const TAB_BAR_CONTENT_HEIGHT = 60;
const TAB_BAR_VERTICAL_PADDING = 4;

// =============================================================================
// Tab shell — ON-SET 2 information architecture (pilot v5):
//   Talent:   Today · Roles · Applications · Messages · Profile
//   Producer: Projects · Talent · Bookings · Messages · Account
//
// Ink does the selecting: the active tab is ink (label + filled symbol), the
// rest secondary (label + outline symbol). No amber in the bar; amber is
// reserved for the one primary action on the screen. Selecting a tab plays
// one short effect on its symbol (docs/design/motion-guideline.md).
//
// Background (src/lib/tab-bar-layout.ts): Liquid Glass on iOS 26+, system
// blur on older iOS, the opaque canvas on Android and under Reduce
// Transparency. On iOS the bar floats over the screens so content scrolls
// beneath it; every tab screen leaves room with useTabBarInset().
//
// Every route stays REGISTERED. A tab that is not in a role's bar is hidden
// with tabBarItemStyle.display, never unmounted, so every stored
// Notification.actionRoute keeps resolving (/(tabs)/tapes, /(tabs)/bookings
// for talent, /(tabs)/index). Tapes now lives as a segment of Applications;
// its tab route stays as an alias.
//
// Why not NativeTabs: in this expo-router version a `hidden` native tab
// cannot be navigated to at all, which would break those stored routes and
// the role-dependent bars. Revisit when hidden native tabs stay routable.
// =============================================================================

export default function TabLayout() {
  const theme = useTheme();
  const { t, i18n } = useTranslation();
  const insets = useSafeAreaInsets();
  const session = useSession();
  // Q2.5 (T-11): the tab shell is the widest authed surface in the app, so
  // the guard sits on the layout rather than on five screens.
  const access = useRouteGuard();
  const isProducer =
    session.status === 'signed-in' && session.pair.user.role === Roles.PRODUCER;
  const locale = i18n.language === 'en' ? 'en' : 'ar';
  const backgroundKind = useTabBarBackgroundKind();
  const floats = tabBarFloats(Platform.OS);

  if (access.kind !== 'allow') return null;

  const talentOnly = isProducer ? { display: 'none' as const } : undefined;
  const producerOnly = isProducer ? undefined : { display: 'none' as const };
  const never = { display: 'none' as const };

  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: theme.text.primary,
        tabBarInactiveTintColor: theme.text.secondary,
        headerShown: false,
        tabBarButton: HapticTab,
        tabBarShowLabel: true,
        tabBarLabel: ({ color, children }) => (
          <RNText
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.85}
            maxFontSizeMultiplier={1.3}
            style={{
              color,
              fontSize: TAB_LABEL.size,
              lineHeight: locale === 'en' ? TAB_LABEL.lineHeight : TAB_LABEL.arLineHeight,
              // The navigator sizes the label box to the font size; an explicit
              // min height keeps Arabic marks and descenders inside it.
              minHeight: locale === 'en' ? TAB_LABEL.lineHeight : TAB_LABEL.arLineHeight,
              fontFamily: fontFamilyFor(locale, '500'),
              textAlign: 'center',
            }}
          >
            {children}
          </RNText>
        ),
        // iOS: glass / blur / canvas behind a floating bar. Android keeps the
        // opaque canvas bar in the layout flow (no background element).
        tabBarBackground: floats ? () => <TabBarBackground kind={backgroundKind} /> : undefined,
        // Height is explicit so a 24 pt symbol plus a 12/16 label fit; the
        // safe-area inset is added back because an explicit height replaces
        // the navigator's own.
        tabBarStyle: {
          ...(floats
            ? { position: 'absolute' as const, backgroundColor: 'transparent' }
            : { backgroundColor: theme.bg }),
          borderTopWidth: tabBarHasHairline(backgroundKind) ? StyleSheet.hairlineWidth : 0,
          borderTopColor: theme.border,
          height: TAB_BAR_CONTENT_HEIGHT + insets.bottom,
          paddingTop: TAB_BAR_VERTICAL_PADDING,
          paddingBottom: insets.bottom + TAB_BAR_VERTICAL_PADDING,
        },
      }}
    >
      {/* Order = bar order (RN flips it under RTL). */}
      <Tabs.Screen
        name="hub"
        options={{
          title: t('tabs.today'),
          tabBarAccessibilityLabel: t('tabs.today'),
          tabBarItemStyle: talentOnly,
          tabBarIcon: ({ color, focused }) => (
            <TabBarIcon route="hub" focused={focused} color={color} size={TAB_ICON_SIZE} />
          ),
        }}
      />
      <Tabs.Screen
        name="projects"
        options={{
          title: t('tabs.projects'),
          tabBarAccessibilityLabel: t('tabs.projects'),
          tabBarItemStyle: producerOnly,
          tabBarIcon: ({ color, focused }) => (
            <TabBarIcon route="projects" focused={focused} color={color} size={TAB_ICON_SIZE} />
          ),
        }}
      />
      {/* Talent "Roles". The ROUTE stays `explore`: stored notification
          routes point at /(tabs)/explore. */}
      <Tabs.Screen
        name="explore"
        options={{
          title: t('tabs.roles'),
          tabBarAccessibilityLabel: t('tabs.roles'),
          tabBarItemStyle: talentOnly,
          tabBarIcon: ({ color, focused }) => (
            <TabBarIcon route="explore" focused={focused} color={color} size={TAB_ICON_SIZE} />
          ),
        }}
      />
      {/* Producer "Talent" (talent search). Route stays `discover`. */}
      <Tabs.Screen
        name="discover"
        options={{
          title: t('tabs.talent'),
          tabBarAccessibilityLabel: t('tabs.talent'),
          tabBarItemStyle: producerOnly,
          tabBarIcon: ({ color, focused }) => (
            <TabBarIcon route="discover" focused={focused} color={color} size={TAB_ICON_SIZE} />
          ),
        }}
      />
      <Tabs.Screen
        name="applications"
        options={{
          title: t('tabs.applicationsTab'),
          tabBarAccessibilityLabel: t('tabs.applicationsTab'),
          tabBarItemStyle: talentOnly,
          tabBarIcon: ({ color, focused }) => (
            <TabBarIcon route="applications" focused={focused} color={color} size={TAB_ICON_SIZE} />
          ),
        }}
      />
      <Tabs.Screen
        name="bookings"
        options={{
          title: t('tabs.bookingsTab'),
          tabBarAccessibilityLabel: t('tabs.bookingsTab'),
          tabBarItemStyle: producerOnly,
          tabBarIcon: ({ color, focused }) => (
            <TabBarIcon route="bookings" focused={focused} color={color} size={TAB_ICON_SIZE} />
          ),
        }}
      />
      {/* Tapes: a segment of Applications in ON-SET 2. Registered, never
          in the bar, so /(tabs)/tapes in stored routes still opens. */}
      <Tabs.Screen
        name="tapes"
        options={{
          title: t('tabs.tapes'),
          tabBarAccessibilityLabel: t('tabs.tapes'),
          tabBarItemStyle: never,
          tabBarIcon: ({ color, focused }) => (
            <TabBarIcon route="tapes" focused={focused} color={color} size={TAB_ICON_SIZE} />
          ),
        }}
      />
      <Tabs.Screen
        name="messages"
        options={{
          title: t('tabs.messagesTab'),
          tabBarAccessibilityLabel: t('tabs.messagesTab'),
          tabBarIcon: ({ color, focused }) => (
            <TabBarIcon route="messages" focused={focused} color={color} size={TAB_ICON_SIZE} />
          ),
        }}
      />
      {/* Me lives at /me so a reload or deep link keeps you there — `/` is
          the root gate (app/index.tsx). */}
      <Tabs.Screen
        name="me"
        options={{
          title: isProducer ? t('tabs.account') : t('tabs.profileTab'),
          tabBarAccessibilityLabel: isProducer ? t('tabs.account') : t('tabs.profileTab'),
          tabBarIcon: ({ color, focused }) => (
            <TabBarIcon route="me" focused={focused} color={color} size={TAB_ICON_SIZE} />
          ),
        }}
      />
      {/* Alias for Me (redirects); registered, never shown in the bar. */}
      <Tabs.Screen
        name="index"
        options={{
          title: t('tabs.profileTab'),
          tabBarItemStyle: never,
        }}
      />
    </Tabs>
  );
}
