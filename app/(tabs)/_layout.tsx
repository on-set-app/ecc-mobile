import { Tabs } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Text as RNText } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { HapticTab } from '@/components/haptic-tab';
import { IconSymbol } from '@/components/ui/icon-symbol';
import { useTheme } from '@/src/design/theme';
import { cairoFontByWeight } from '@/src/design/tokens';
import { useRouteGuard } from '@/src/lib/route-guard';
import { Roles } from '@/src/shared/enums';
import { useSession } from '@/src/store/session';

const TAB_LABEL_SIZE = 11;
const TAB_LABEL_LINE_HEIGHT = 16;
const TAB_BAR_CONTENT_HEIGHT = 58;
const TAB_BAR_VERTICAL_PADDING = 4;

export default function TabLayout() {
  const theme = useTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const session = useSession();
  // Q2.5 (T-11): the tab shell is the widest authed surface in the app, so
  // the guard sits on the layout rather than on five screens. A signed-out
  // /hub or /settings used to render the shell and then show the raw
  // "Missing access token" the first tab fetch came back with.
  const access = useRouteGuard();
  const isProducer =
    session.status === 'signed-in' && session.pair.user.role === Roles.PRODUCER;

  if (access.kind !== 'allow') return null;

  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: theme.accent,
        tabBarInactiveTintColor: theme.text.tertiary,
        headerShown: false,
        tabBarButton: HapticTab,
        // ON-SET: labeled tabs — a small caption under each icon names the
        // destination. Active state is the violet accent tint on both.
        tabBarShowLabel: true,
        // Own label element: the navigator's label box was sized to the
        // font size (11 px tall for a 16 px line), which clipped Cairo's
        // ascenders and Arabic marks whatever lineHeight was set.
        // 11 pt is the HIG floor.
        tabBarLabel: ({ color, children }) => (
          <RNText
            numberOfLines={1}
            allowFontScaling={false}
            style={{
              color,
              fontSize: TAB_LABEL_SIZE,
              lineHeight: TAB_LABEL_LINE_HEIGHT,
              minHeight: TAB_LABEL_LINE_HEIGHT,
              fontFamily: cairoFontByWeight['600'],
              textAlign: 'center',
            }}
          >
            {children}
          </RNText>
        ),
        // Flat opaque bar: surface bg + opaque 1px top hairline. No blur,
        // no translucency, no floating/absolute positioning.
        // Explicit height: the default 49 pt bar has no room for a 24 pt
        // icon plus an 11/16 Cairo label, which clipped the label's lower
        // half. The safe-area inset is added back because setting a height
        // replaces the navigator's own inset handling.
        tabBarStyle: {
          backgroundColor: theme.surface,
          borderTopWidth: 1,
          borderTopColor: theme.border,
          height: TAB_BAR_CONTENT_HEIGHT + insets.bottom,
          paddingTop: TAB_BAR_VERTICAL_PADDING,
          paddingBottom: insets.bottom + TAB_BAR_VERTICAL_PADDING,
        },
      }}
    >
      {/* Tab order, LTR: [Home | Tapes | Search | Chat | Me] for talent,
          [Projects | Discover | Chat | Me] for producer. RN
          auto-flips the order in RTL with the layout direction so we don't
          reverse manually here.

          Nothing is ever unmounted to hide it — a hidden tab is hidden with
          tabBarItemStyle.display so the route stays REGISTERED and every
          persisted Notification.actionRoute keeps resolving. Phase 8 retires
          the Applications tab from the talent's bar this way rather than by
          renaming the file: production rows point at /(tabs)/applications,
          and the screen is still reachable from the Home counter, from
          notifications, and from role screens. */}

      {/* ON-SET Phase 8: Home — the talent's landing screen. `app/index.tsx`
          redirects talents here; producers keep landing on Me. */}
      <Tabs.Screen
        name="hub"
        options={{
          title: t('tabs.home'),
          tabBarAccessibilityLabel: t('tabs.home'),
          tabBarItemStyle: isProducer ? { display: 'none' } : undefined,
          tabBarIcon: ({ color }) => (
            <IconSymbol size={24} name="house" color={color} />
          ),
        }}
      />
      {/* ON-SET Phase 5: the self-tape studio gets its own tab. */}
      <Tabs.Screen
        name="tapes"
        options={{
          title: t('tabs.tapes'),
          tabBarAccessibilityLabel: t('tabs.tapes'),
          tabBarItemStyle: isProducer ? { display: 'none' } : undefined,
          tabBarIcon: ({ color }) => (
            <IconSymbol size={24} name="video.fill" color={color} />
          ),
        }}
      />
      {/* ON-SET Phase 7: the talent feed is now Search — role-fit ranking,
          free text, filters, drafts. The ROUTE stays `explore` on purpose:
          persisted Notification.actionRoute values point at /(tabs)/explore
          and renaming the file would break every one of them. */}
      <Tabs.Screen
        name="explore"
        options={{
          title: t('tabs.search'),
          tabBarAccessibilityLabel: t('tabs.search'),
          tabBarItemStyle: isProducer ? { display: 'none' } : undefined,
          tabBarIcon: ({ color }) => (
            <IconSymbol size={24} name="magnifyingglass" color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="projects"
        options={{
          title: t('tabs.projects'),
          tabBarAccessibilityLabel: t('tabs.projects'),
          tabBarItemStyle: isProducer ? undefined : { display: 'none' },
          tabBarIcon: ({ color }) => <IconSymbol size={24} name="film.fill" color={color} />,
        }}
      />
      {/* Talent Search Sprint: producer-only Discover tab. Hidden for talent
          via tabBarItemStyle (kept registered so direct deep-links resolve). */}
      <Tabs.Screen
        name="discover"
        options={{
          title: t('tabs.discover'),
          tabBarAccessibilityLabel: t('tabs.discover'),
          tabBarItemStyle: isProducer ? undefined : { display: 'none' },
          tabBarIcon: ({ color }) => (
            <IconSymbol size={24} name="magnifyingglass" color={color} />
          ),
        }}
      />
      {/* Applications: registered, never shown in the bar. Retired from the
          talent's five tabs by Phase 8 (Home carries the counter that opens
          it), and it was never a producer tab. Do NOT rename or delete this
          file — stored notification routes point at it. */}
      <Tabs.Screen
        name="applications"
        options={{
          title: t('tabs.applications'),
          tabBarAccessibilityLabel: t('tabs.applications'),
          tabBarItemStyle: { display: 'none' },
          tabBarIcon: ({ color }) => (
            <IconSymbol size={24} name="checkmark.seal.fill" color={color} />
          ),
        }}
      />
      {/* Bookings: registered, never shown in the bar. It was producer-only
          (talents see BOOKED applications inline on Applications); production
          round 1 retired it from the producer's bar too — bookings are
          reached from the project's applicants, the applicant's "Open
          booking" CTA, the chat offer card and notifications. Same pattern
          as Applications above: do NOT delete or rename the file — stored
          notification routes may point at /(tabs)/bookings, and
          /bookings/[id] detail stays the canonical booking screen. */}
      <Tabs.Screen
        name="bookings"
        options={{
          title: t('tabs.bookings'),
          tabBarAccessibilityLabel: t('tabs.bookings'),
          tabBarItemStyle: { display: 'none' },
          tabBarIcon: ({ color }) => (
            <IconSymbol size={24} name="calendar.badge.checkmark" color={color} />
          ),
        }}
      />
      {/* Sprint 6: Messages tab — visible to BOTH roles. Talent + producer
          share the same inbox surface; rows are filtered server-side by
          participant. Order: between content-tabs and Profile so the
          icon sits where users instinctively expect a chat icon. */}
      <Tabs.Screen
        name="messages"
        options={{
          title: t('tabs.messages'),
          tabBarAccessibilityLabel: t('tabs.messages'),
          tabBarIcon: ({ color }) => (
            <IconSymbol size={24} name="bubble.left.fill" color={color} />
          ),
        }}
      />
      {/* Me lives at /me so a reload or deep link keeps you there — `/` is
          the root gate (app/index.tsx), which sends a talent to Home. */}
      <Tabs.Screen
        name="me"
        options={{
          title: t('tabs.profile'),
          tabBarAccessibilityLabel: t('tabs.profile'),
          tabBarIcon: ({ color }) => <IconSymbol size={24} name="person.fill" color={color} />,
        }}
      />
      {/* Alias for Me (redirects); registered, never shown in the bar. */}
      <Tabs.Screen
        name="index"
        options={{
          title: t('tabs.profile'),
          tabBarItemStyle: { display: 'none' },
        }}
      />
    </Tabs>
  );
}
