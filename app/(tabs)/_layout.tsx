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
      <Tabs.Screen
        name="index"
        options={{
          title: t('tabs.profile'),
          tabBarAccessibilityLabel: t('tabs.profile'),
          tabBarIcon: ({ color }) => <IconSymbol size={26} name="person.fill" color={color} />,
        }}
      />
      {/* Producers see Projects (their casting calls); talents still see
          Explore (the "Discovery, soon" placeholder for the future feed).
          The non-active tab is hidden by setting tabBarItemStyle.display
          rather than unmounted, so direct deep-links keep working. */}
      <Tabs.Screen
        name="projects"
        options={{
          title: t('tabs.projects'),
          tabBarAccessibilityLabel: t('tabs.projects'),
          tabBarItemStyle: isProducer ? undefined : { display: 'none' },
          tabBarIcon: ({ color }) => <IconSymbol size={26} name="paperplane.fill" color={color} />,
        }}
      />
      <Tabs.Screen
        name="explore"
        options={{
          title: t('tabs.explore'),
          tabBarAccessibilityLabel: t('tabs.explore'),
          tabBarItemStyle: isProducer ? { display: 'none' } : undefined,
          tabBarIcon: ({ color }) => <IconSymbol size={26} name="paperplane.fill" color={color} />,
        }}
      />
    </Tabs>
  );
}
