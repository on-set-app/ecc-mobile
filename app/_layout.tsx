import {
  Cairo_400Regular,
  Cairo_500Medium,
  Cairo_600SemiBold,
  Cairo_700Bold,
  useFonts,
} from '@expo-google-fonts/cairo';
import { DarkTheme, DefaultTheme, ThemeProvider } from 'expo-router/react-navigation';
import { Stack, useRouter } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import 'react-native-reanimated';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ConfirmSheetProvider, ToastProvider } from '@/src/design/components';
import { ThemePreferenceProvider, useTheme } from '@/src/design/theme';
import { color } from '@/src/design/tokens';
import { ensurePushRegistration } from '@/src/lib/push-registration';
import { usePushTapHandler } from '@/src/lib/push-tap-handler';
import { getSyncedLocale, setSyncedLocale, shouldSyncLocale } from '@/src/lib/locale-preference';
import { setUserLocale } from '@/src/lib/users-client';
import { hydrateTalentOnboarding } from '@/src/store/onboarding';
import { hydrateSession, useSession } from '@/src/store/session';
import { hydrateLocale, isLayoutRtl } from '@/src/i18n';

// Hold the splash screen until both:
//   1. The session is hydrated (so we don't bounce off /welcome)
//   2. Cairo font weights are loaded (so we don't FOUT into system font)
// Cairo carries Latin + Arabic glyphs in a single typeface — one font load
// covers both locales and guarantees identical baseline/metrics across them.
SplashScreen.preventAutoHideAsync().catch(() => {
  // No-op: a stale splash lock can throw on Fast Refresh; safe to ignore.
});

export const unstable_settings = {
  anchor: 'index',
};

// RTL-aware navigation animation. When the system is in RTL (Arabic), forward
// navigation should slide IN from the left (so the user perceives "moving
// forward" matching the visual reading direction), and back-navigation slides
// the opposite way. `I18nManager.isRTL` is the source of truth — it picks up
// the bridge-level direction set in src/i18n/index.ts.
const FORWARD_ANIMATION = isLayoutRtl() ? 'slide_from_left' : 'slide_from_right';

export default function RootLayout() {
  // Theme-preference context must wrap the whole tree (including the nav
  // theme + status bar below, which read the resolved scheme via useTheme).
  return (
    <ThemePreferenceProvider>
      <RootLayoutInner />
    </ThemePreferenceProvider>
  );
}

function RootLayoutInner() {
  // Resolved scheme = user preference ('light'/'dark') or OS scheme when the
  // preference is 'system' — see ThemePreferenceProvider in src/design/theme.ts.
  const isDark = useTheme().scheme === 'dark';
  const [sessionReady, setSessionReady] = useState(false);
  const session = useSession();
  const { i18n } = useTranslation();

  const [fontsLoaded] = useFonts({
    Cairo_400Regular,
    Cairo_500Medium,
    Cairo_600SemiBold,
    Cairo_700Bold,
  });

  useEffect(() => {
    // T-05: onboarding progress is read here, not in the screen that needs
    // it — `app/index.tsx` decides where to send the user during render and
    // cannot await a promise.
    // The stored language is applied before the splash hides, so a user who
    // picked English never sees a frame of the device language.
    Promise.all([hydrateSession(), hydrateTalentOnboarding(), hydrateLocale()]).finally(() =>
      setSessionReady(true),
    );
  }, []);

  // Sync the app language to the backend so server-rendered notifications
  // and system messages match what the user reads. Only when it differs
  // from what was last synced for this account — the first signed-in run,
  // or after an explicit switch — never the device locale on every start.
  // A failed PATCH is retried on the next start.
  useEffect(() => {
    if (session.status !== 'signed-in') return;
    const lang: 'en' | 'ar' = i18n.language === 'en' ? 'en' : 'ar';
    let cancelled = false;
    void (async () => {
      const synced = await getSyncedLocale();
      if (cancelled || !shouldSyncLocale(lang, synced)) return;
      try {
        await setUserLocale(lang);
        await setSyncedLocale(lang);
      } catch {
        // Best-effort; notifications fall back gracefully.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [session.status, i18n.language]);

  // Sprint 7: register Expo push token on first signed-in transition.
  // Permission prompt fires here on iOS/Android — declined permission
  // is silent (push won't work but the app still functions). The
  // backend upserts on token so subsequent calls are idempotent + only
  // useful when a token has rotated.
  useEffect(() => {
    if (session.status !== 'signed-in') return;
    void ensurePushRegistration();
  }, [session.status]);

  // Sprint 7: deep-link push taps via data.actionRoute. Covers cold
  // start (app killed → tap → launch + route) and warm-tap (app
  // backgrounded → tap → resume + route).
  const router = useRouter();
  usePushTapHandler(router);

  const ready = sessionReady && fontsLoaded;

  useEffect(() => {
    if (ready) {
      SplashScreen.hideAsync().catch(() => undefined);
    }
  }, [ready]);

  const navTheme = isDark
    ? { ...DarkTheme, colors: { ...DarkTheme.colors, background: color.bg.dark } }
    : { ...DefaultTheme, colors: { ...DefaultTheme.colors, background: color.bg.light } };

  if (!ready) {
    return <View style={{ flex: 1, backgroundColor: isDark ? color.bg.dark : color.bg.light }} />;
  }

  return (
    <SafeAreaProvider>
    <ThemeProvider value={navTheme}>
      <ToastProvider>
      <ConfirmSheetProvider>
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: isDark ? color.bg.dark : color.bg.light },
        }}
      >
        <Stack.Screen name="index" />
        <Stack.Screen name="welcome" options={{ animation: 'fade' }} />
        <Stack.Screen name="funnel/cats" options={{ animation: FORWARD_ANIMATION }} />
        <Stack.Screen name="funnel/skills" options={{ animation: FORWARD_ANIMATION }} />
        <Stack.Screen name="legal" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
        <Stack.Screen name="auth" />
        <Stack.Screen name="role" options={{ animation: 'fade' }} />
        <Stack.Screen name="talent-onboarding" options={{ animation: FORWARD_ANIMATION }} />
        <Stack.Screen name="producer-onboarding" options={{ animation: FORWARD_ANIMATION }} />
        <Stack.Screen name="profile-edit" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
        <Stack.Screen name="producer-profile-edit" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
        <Stack.Screen name="verify-producer" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
        <Stack.Screen name="projects/new" options={{ animation: FORWARD_ANIMATION }} />
        <Stack.Screen name="projects/[id]/index" options={{ animation: FORWARD_ANIMATION }} />
        <Stack.Screen name="projects/[id]/logistics" options={{ animation: FORWARD_ANIMATION }} />
        <Stack.Screen name="projects/[id]/roles" options={{ animation: FORWARD_ANIMATION }} />
        <Stack.Screen name="projects/[id]/review" options={{ animation: FORWARD_ANIMATION }} />
        <Stack.Screen name="projects/[id]/submitted" options={{ animation: 'fade', gestureEnabled: false }} />
        <Stack.Screen name="projects/[id]/applications" options={{ animation: FORWARD_ANIMATION }} />
        <Stack.Screen name="applications/[id]" options={{ animation: FORWARD_ANIMATION }} />
        <Stack.Screen name="bookings/[id]" options={{ animation: FORWARD_ANIMATION }} />
        <Stack.Screen name="threads/[id]" options={{ animation: FORWARD_ANIMATION }} />
        <Stack.Screen
          name="profiles/talent/[id]/index"
          options={{ animation: FORWARD_ANIMATION }}
        />
        <Stack.Screen
          name="profiles/talent/[id]/credits"
          options={{ animation: FORWARD_ANIMATION }}
        />
        <Stack.Screen
          name="profiles/producer/[id]/index"
          options={{ animation: FORWARD_ANIMATION }}
        />
        <Stack.Screen
          name="notifications/index"
          options={{ animation: FORWARD_ANIMATION }}
        />
        <Stack.Screen name="profile-complete" options={{ animation: FORWARD_ANIMATION }} />
        <Stack.Screen name="reminders" options={{ animation: FORWARD_ANIMATION }} />
        <Stack.Screen name="settings" options={{ animation: FORWARD_ANIMATION }} />
        <Stack.Screen name="roles/[id]" options={{ animation: FORWARD_ANIMATION }} />
        <Stack.Screen
          name="projects/[id]/role-builder"
          options={{ presentation: 'modal', animation: 'slide_from_bottom' }}
        />
        <Stack.Screen name="(tabs)" />
      </Stack>
      </ConfirmSheetProvider>
      </ToastProvider>
      <StatusBar style={isDark ? 'light' : 'dark'} />
    </ThemeProvider>
    </SafeAreaProvider>
  );
}
