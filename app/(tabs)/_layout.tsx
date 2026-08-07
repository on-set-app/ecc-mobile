import { Tabs } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { HapticTab } from '@/components/haptic-tab';
import { IconSymbol } from '@/components/ui/icon-symbol';
import { useTheme } from '@/src/design/theme';
import { cairoFontByWeight } from '@/src/design/tokens';
import { Roles } from '@/src/shared/enums';
import { useSession } from '@/src/store/session';

export default function TabLayout() {
  const theme = useTheme();
  const { t } = useTranslation();
  const session = useSession();
  const isProducer =
    session.status === 'signed-in' && session.pair.user.role === Roles.PRODUCER;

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
        tabBarLabelStyle: {
          fontSize: 10.5,
          // Cairo's tall line box overflows the default 49px bar height —
          // an explicit lineHeight keeps icon+label inside it on all targets.
          lineHeight: 14,
          fontWeight: '600',
          fontFamily: cairoFontByWeight['600'],
        },
        // Flat opaque bar: surface bg + opaque 1px top hairline. No blur,
        // no translucency, no floating/absolute positioning.
        tabBarStyle: {
          backgroundColor: theme.surface,
          borderTopWidth: 1,
          borderTopColor: theme.border,
        },
      }}
    >
      {/* Tab order, LTR: [Explore | Applications | Profile] for talent,
          [Projects | Profile] for producer. RN auto-flips the order in
          RTL via I18nManager.isRTL so we don't reverse manually here.
          The non-active tab is hidden by setting tabBarItemStyle.display
          rather than unmounted, so direct deep-links keep working. */}
      {/* ON-SET Phase 7: the talent feed is now Search — role-fit ranking,
          free text, filters, drafts. The ROUTE stays `explore` on purpose:
          persisted Notification.actionRoute values point at /(tabs)/explore
          and renaming the file would break every one of them. Phase 8 owns
          the nav restructure together with the deep-link aliases that make
          the rename safe. */}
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
      {/* ON-SET Phase 5: the self-tape studio gets its own tab. Applications
          keeps its own segment control; tapes are no longer buried in it. */}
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
      <Tabs.Screen
        name="applications"
        options={{
          title: t('tabs.applications'),
          tabBarAccessibilityLabel: t('tabs.applications'),
          tabBarItemStyle: isProducer ? { display: 'none' } : undefined,
          tabBarIcon: ({ color }) => (
            <IconSymbol size={24} name="checkmark.seal.fill" color={color} />
          ),
        }}
      />
      {/* Sprint 6 polish: Bookings tab — producer only. Talents see their
          BOOKED applications inline on the Applications tab so this tab is
          hidden for them. Producer's standalone bookings dashboard with
          active / completed / cancelled folders. */}
      <Tabs.Screen
        name="bookings"
        options={{
          title: t('tabs.bookings'),
          tabBarAccessibilityLabel: t('tabs.bookings'),
          tabBarItemStyle: isProducer ? undefined : { display: 'none' },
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
      <Tabs.Screen
        name="index"
        options={{
          title: t('tabs.profile'),
          tabBarAccessibilityLabel: t('tabs.profile'),
          tabBarIcon: ({ color }) => <IconSymbol size={24} name="person.fill" color={color} />,
        }}
      />
    </Tabs>
  );
}
