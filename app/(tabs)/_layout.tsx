import { Tabs } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Platform, StyleSheet } from 'react-native';

import { HapticTab } from '@/components/haptic-tab';
import { IconSymbol } from '@/components/ui/icon-symbol';
import { useTheme } from '@/src/design/theme';
import { color } from '@/src/design/tokens';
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
        // Icon-only tabs — labels are noise when icons are this clear, and
        // the strategy lens is "fewer elements, each more confident". Active
        // state is communicated through the brand-gold tint on the icon.
        tabBarShowLabel: false,
        tabBarStyle: {
          backgroundColor:
            Platform.OS === 'ios'
              ? theme.glass
              : theme.scheme === 'dark'
                ? color.surface.dark
                : color.surface.light,
          borderTopWidth: StyleSheet.hairlineWidth,
          borderTopColor: theme.glassBorder,
        },
      }}
    >
      {/* Tab order, LTR: [Explore | Applications | Profile] for talent,
          [Projects | Profile] for producer. RN auto-flips the order in
          RTL via I18nManager.isRTL so we don't reverse manually here.
          The non-active tab is hidden by setting tabBarItemStyle.display
          rather than unmounted, so direct deep-links keep working. */}
      <Tabs.Screen
        name="explore"
        options={{
          title: t('tabs.explore'),
          tabBarAccessibilityLabel: t('tabs.explore'),
          tabBarItemStyle: isProducer ? { display: 'none' } : undefined,
          tabBarIcon: ({ color }) => <IconSymbol size={26} name="paperplane.fill" color={color} />,
        }}
      />
      <Tabs.Screen
        name="projects"
        options={{
          title: t('tabs.projects'),
          tabBarAccessibilityLabel: t('tabs.projects'),
          tabBarItemStyle: isProducer ? undefined : { display: 'none' },
          tabBarIcon: ({ color }) => <IconSymbol size={26} name="film.fill" color={color} />,
        }}
      />
      {/* Talent Search Sprint: producer-only Discover tab. Hidden for talent
          via tabBarItemStyle (kept registered so direct deep-links resolve). */}
      <Tabs.Screen
        name="discover"
        options={{
          title: t('tabs.discover', { defaultValue: 'Discover' }),
          tabBarAccessibilityLabel: t('tabs.discover', { defaultValue: 'Discover' }),
          tabBarItemStyle: isProducer ? undefined : { display: 'none' },
          tabBarIcon: ({ color }) => (
            <IconSymbol size={26} name="magnifyingglass" color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="applications"
        options={{
          title: t('applications.tabTitle'),
          tabBarAccessibilityLabel: t('applications.tabTitle'),
          tabBarItemStyle: isProducer ? { display: 'none' } : undefined,
          tabBarIcon: ({ color }) => (
            <IconSymbol size={26} name="checkmark.seal.fill" color={color} />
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
          title: t('bookings.tabTitle', { defaultValue: 'Bookings' }),
          tabBarAccessibilityLabel: t('bookings.tabTitle', {
            defaultValue: 'Bookings',
          }),
          tabBarItemStyle: isProducer ? undefined : { display: 'none' },
          tabBarIcon: ({ color }) => (
            <IconSymbol size={26} name="calendar.badge.checkmark" color={color} />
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
          title: t('messaging.title', { defaultValue: 'Messages' }),
          tabBarAccessibilityLabel: t('messaging.title', {
            defaultValue: 'Messages',
          }),
          tabBarIcon: ({ color }) => (
            <IconSymbol size={26} name="bubble.left.fill" color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="index"
        options={{
          title: t('tabs.profile'),
          tabBarAccessibilityLabel: t('tabs.profile'),
          tabBarIcon: ({ color }) => <IconSymbol size={26} name="person.fill" color={color} />,
        }}
      />
    </Tabs>
  );
}
