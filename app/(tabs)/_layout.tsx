import { Tabs } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Platform, StyleSheet } from 'react-native';

import { HapticTab } from '@/components/haptic-tab';
import { IconSymbol } from '@/components/ui/icon-symbol';
import { useTheme } from '@/src/design/theme';
import { color } from '@/src/design/tokens';

export default function TabLayout() {
  const theme = useTheme();
  const { t } = useTranslation();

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
      <Tabs.Screen
        name="explore"
        options={{
          title: t('tabs.explore'),
          tabBarAccessibilityLabel: t('tabs.explore'),
          tabBarIcon: ({ color }) => <IconSymbol size={26} name="paperplane.fill" color={color} />,
        }}
      />
    </Tabs>
  );
}
