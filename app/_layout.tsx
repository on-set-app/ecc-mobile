import { DarkTheme, DefaultTheme, ThemeProvider } from '@react-navigation/native';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { useColorScheme, View } from 'react-native';
import 'react-native-reanimated';

import { ToastProvider } from '@/src/design/components';
import { color } from '@/src/design/tokens';
import { hydrateSession } from '@/src/store/session';
import '@/src/i18n';

export const unstable_settings = {
  anchor: 'index',
};

export default function RootLayout() {
  const scheme = useColorScheme();
  const isDark = scheme === 'dark';
  const [ready, setReady] = useState(false);

  useEffect(() => {
    hydrateSession().finally(() => setReady(true));
  }, []);

  const navTheme = isDark
    ? { ...DarkTheme, colors: { ...DarkTheme.colors, background: color.bg.dark } }
    : { ...DefaultTheme, colors: { ...DefaultTheme.colors, background: color.bg.light } };

  if (!ready) {
    return <View style={{ flex: 1, backgroundColor: isDark ? color.bg.dark : color.bg.light }} />;
  }

  return (
    <ThemeProvider value={navTheme}>
      <ToastProvider>
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: isDark ? color.bg.dark : color.bg.light },
        }}
      >
        <Stack.Screen name="index" />
        <Stack.Screen name="onboarding" options={{ animation: 'fade' }} />
        <Stack.Screen name="role-splash" options={{ animation: 'fade' }} />
        <Stack.Screen name="auth" />
        <Stack.Screen name="role" options={{ animation: 'fade' }} />
        <Stack.Screen name="talent-onboarding" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="producer-onboarding" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="profile-edit" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
        <Stack.Screen name="producer-profile-edit" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
        <Stack.Screen name="verify-producer" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
        <Stack.Screen name="projects/new" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="projects/[id]/index" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="projects/[id]/logistics" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="projects/[id]/roles" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen
          name="projects/[id]/role-builder"
          options={{ presentation: 'modal', animation: 'slide_from_bottom' }}
        />
        <Stack.Screen name="(tabs)" />
      </Stack>
      </ToastProvider>
      <StatusBar style={isDark ? 'light' : 'dark'} />
    </ThemeProvider>
  );
}
