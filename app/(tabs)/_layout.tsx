import { Tabs } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useIsFocused } from 'expo-router/react-navigation';
import { useEffect } from 'react';
import {
  type ColorValue,
  Platform,
  StyleSheet,
  Text as RNText,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { HapticTab } from '@/components/haptic-tab';
import { TabBarBackground, useTabBarBackgroundKind } from '@/components/ui/tab-bar-background';
import { TabBarIcon } from '@/components/ui/tab-bar-icon';
import { useToastBottomBar } from '@/src/design/components/ToastProvider';
import { useTheme } from '@/src/design/theme';
import { fontFamilyFor, typography } from '@/src/design/tokens';
import { useRouteGuard } from '@/src/lib/route-guard';
import {
  DOCKED_TAB_BAR_HEIGHT,
  DOCKED_TAB_BAR_PADDING_VERTICAL,
  floatingTabBarFrame,
  tabBarChrome,
  tabBarFloats,
  TabBarLabelKeys,
  TabBarOutlines,
} from '@/src/lib/tab-bar-layout';
import { Roles } from '@/src/shared/enums';
import { useSession } from '@/src/store/session';

// Caption 12 is the tab-label style (DS). The navigator's own label box was
// sized to the font size, which clipped Plex Arabic marks, so the label is
// our own element with an explicit line box.
const TAB_LABEL = typography.scale.caption;
const TAB_ICON_SIZE = 24;
// The solid capsule's lift: the same soft shadow as the toast (floating chrome).
const TAB_BAR_SHADOW_RADIUS = 16;
const TAB_BAR_SHADOW_OFFSET = { width: 0, height: 4 } as const;
const TAB_BAR_ELEVATION = 4;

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
// Shape (src/lib/tab-bar-layout.ts, tested): on iOS and Android the bar is a
// floating capsule, inset the same on both sides (one number, so
// LTR and RTL match) and lifted onto the safe-area line above the home
// indicator. It floats over the screens so content scrolls beneath it; every
// tab screen leaves room with useTabBarInset(). Web keeps the docked bar.
// Background: Liquid Glass on iOS 26+, system blur on older iOS, the opaque
// `surface` with a `borderControl` outline and a soft shadow on Android and
// under Reduce Transparency.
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
  const { width: windowWidth } = useWindowDimensions();
  const session = useSession();
  // Q2.5 (T-11): the tab shell is the widest authed surface in the app, so
  // the guard sits on the layout rather than on five screens.
  const access = useRouteGuard();
  const isProducer =
    session.status === 'signed-in' && session.pair.user.role === Roles.PRODUCER;
  const locale = i18n.language === 'en' ? 'en' : 'ar';
  const backgroundKind = useTabBarBackgroundKind();
  const floats = tabBarFloats(Platform.OS);
  const frame = floatingTabBarFrame({
    windowWidth,
    safeAreaBottom: insets.bottom,
    safeAreaLeft: insets.left,
    safeAreaRight: insets.right,
  });
  const chrome = tabBarChrome({ platform: Platform.OS, kind: backgroundKind });
  const outlineWidth = chrome.outline === TabBarOutlines.None ? 0 : StyleSheet.hairlineWidth;
  const outlineColor =
    chrome.outline === TabBarOutlines.Control ? theme.borderControl : theme.border;

  // The toast host sits above the floating capsule on the tab screens, through
  // the same registry BottomBar uses. Not while a pushed screen or modal
  // covers the tabs (the layout is then unfocused in the root stack).
  const reportBottomBar = useToastBottomBar();
  const tabsFocused = useIsFocused();
  const toastClearance = floats && tabsFocused ? frame.bottom + frame.height : null;
  useEffect(() => {
    reportBottomBar(toastClearance);
    return () => reportBottomBar(null);
  }, [reportBottomBar, toastClearance]);

  if (access.kind !== 'allow') return null;

  const talentOnly = isProducer ? { display: 'none' as const } : undefined;
  const producerOnly = isProducer ? undefined : { display: 'none' as const };
  const never = { display: 'none' as const };

  // Caption 12 in the bar. `text` replaces the route title where the bar
  // shows a shorter word (Applications → Apps); the title stays the item's
  // accessibility label. Every bar label is width-checked at 360 pt in
  // src/lib/tab-bar-layout.test.ts.
  const barLabel = (text?: string) =>
    function TabLabel({ color, children }: { color: ColorValue; children: string }) {
      return (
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
          {text ?? children}
        </RNText>
      );
    };

  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: theme.text.primary,
        tabBarInactiveTintColor: theme.text.secondary,
        headerShown: false,
        tabBarButton: HapticTab,
        tabBarShowLabel: true,
        tabBarLabel: barLabel(),
        // tabBarHideOnKeyboard stays off: the navigator slides a hidden bar
        // down by its height plus the safe area only, so the floating capsule
        // would stay visible by its lift. Enabling it needs the slide distance
        // to include frame.bottom.
        // The capsule's fill: glass / blur on iOS, solid surface elsewhere.
        tabBarBackground: floats
          ? () => <TabBarBackground kind={backgroundKind} cornerRadius={frame.cornerRadius} />
          : undefined,
        // Height is explicit so a 24 pt symbol plus a 12/16 label fit. The
        // navigator adds the safe area as padding by default; the capsule
        // sits above it instead, so every padding is set here.
        tabBarStyle: floats
          ? {
              position: 'absolute' as const,
              start: frame.sideInset,
              end: frame.sideInset,
              bottom: frame.bottom,
              height: frame.height,
              paddingTop: frame.paddingVertical,
              paddingBottom: frame.paddingVertical,
              paddingHorizontal: frame.paddingHorizontal,
              borderRadius: frame.cornerRadius,
              borderCurve: 'continuous' as const,
              overflow: chrome.clipBar ? ('hidden' as const) : ('visible' as const),
              // An outline all round, not the docked bar's top hairline.
              borderWidth: outlineWidth,
              borderTopWidth: outlineWidth,
              borderColor: outlineColor,
              ...(chrome.shadow
                ? {
                    // Floating chrome: the solid capsule lifts off white cards.
                    // The fill is on the bar itself so Android has an outline
                    // to cast the elevation shadow from.
                    backgroundColor: theme.surface,
                    shadowColor: theme.shadow.md,
                    shadowOpacity: 1,
                    shadowRadius: TAB_BAR_SHADOW_RADIUS,
                    shadowOffset: TAB_BAR_SHADOW_OFFSET,
                    elevation: TAB_BAR_ELEVATION,
                  }
                : { backgroundColor: 'transparent', elevation: 0 }),
            }
          : {
              backgroundColor: theme.bg,
              borderTopWidth: StyleSheet.hairlineWidth,
              borderTopColor: theme.border,
              height: DOCKED_TAB_BAR_HEIGHT + insets.bottom,
              paddingTop: DOCKED_TAB_BAR_PADDING_VERTICAL,
              paddingBottom: insets.bottom + DOCKED_TAB_BAR_PADDING_VERTICAL,
            },
      }}
    >
      {/* Order = bar order (RN flips it under RTL). */}
      <Tabs.Screen
        name="hub"
        options={{
          title: t('tabs.today'),
          tabBarAccessibilityLabel: t('tabs.today'),
          tabBarLabel: barLabel(t(TabBarLabelKeys.hub)),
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
          tabBarLabel: barLabel(t(TabBarLabelKeys.projects)),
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
          tabBarLabel: barLabel(t(TabBarLabelKeys.explore)),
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
          tabBarLabel: barLabel(t(TabBarLabelKeys.discover)),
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
          tabBarLabel: barLabel(t(TabBarLabelKeys.applications)),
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
          tabBarLabel: barLabel(t(TabBarLabelKeys.bookings)),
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
          tabBarLabel: barLabel(t(TabBarLabelKeys.messages)),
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
          tabBarLabel: barLabel(
            t(isProducer ? TabBarLabelKeys.meProducer : TabBarLabelKeys.meTalent),
          ),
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
