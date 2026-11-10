import {
  IBMPlexMono_500Medium,
  IBMPlexMono_600SemiBold,
} from '@expo-google-fonts/ibm-plex-mono';
import {
  IBMPlexSans_400Regular,
  IBMPlexSans_500Medium,
  IBMPlexSans_600SemiBold,
  IBMPlexSans_700Bold,
  useFonts,
} from '@expo-google-fonts/ibm-plex-sans';
import {
  IBMPlexSansArabic_400Regular,
  IBMPlexSansArabic_500Medium,
  IBMPlexSansArabic_600SemiBold,
  IBMPlexSansArabic_700Bold,
} from '@expo-google-fonts/ibm-plex-sans-arabic';
import {
  IBMPlexSansCondensed_600SemiBold,
  IBMPlexSansCondensed_700Bold,
} from '@expo-google-fonts/ibm-plex-sans-condensed';
import { DarkTheme, DefaultTheme, ThemeProvider } from 'expo-router/react-navigation';
import { Stack, usePathname, useRouter } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import 'react-native-reanimated';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ConfirmSheetProvider, ToastProvider } from '@/src/design/components';
import { ThemePreferenceProvider, useTheme } from '@/src/design/theme';
import { color, fontFamilyFor } from '@/src/design/tokens';
import { isPrimerMoment } from '@/src/lib/notification-primer';
import { ensurePushRegistration, resolvePushAction } from '@/src/lib/push-registration';
import { usePushTapHandler } from '@/src/lib/push-tap-handler';
import { getSyncedLocale, setSyncedLocale, shouldSyncLocale } from '@/src/lib/locale-preference';
import { setUserLocale } from '@/src/lib/users-client';
import { hydrateTalentOnboarding } from '@/src/store/onboarding';
import { hydrateSession, useSession } from '@/src/store/session';
import { hydrateLocale, isLayoutRtl } from '@/src/i18n';

// Hold the splash screen until both:
//   1. The session is hydrated (so we don't bounce off /welcome)
//   2. The IBM Plex faces are loaded (so we don't flash the system font).
// Plex Sans (Latin) and Plex Sans Arabic share metrics by design; Condensed is
// the one display line per screen and Mono is slate data only. Only the
// weights the type ramp uses are loaded.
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
  const theme = useTheme();
  const isDark = theme.scheme === 'dark';
  const [sessionReady, setSessionReady] = useState(false);
  const session = useSession();
  const { i18n } = useTranslation();
  const uiLocale = i18n.language === 'en' ? 'en' : 'ar';

  const [fontsLoaded] = useFonts({
    IBMPlexSans_400Regular,
    IBMPlexSans_500Medium,
    IBMPlexSans_600SemiBold,
    IBMPlexSans_700Bold,
    IBMPlexSansArabic_400Regular,
    IBMPlexSansArabic_500Medium,
    IBMPlexSansArabic_600SemiBold,
    IBMPlexSansArabic_700Bold,
    IBMPlexSansCondensed_600SemiBold,
    IBMPlexSansCondensed_700Bold,
    IBMPlexMono_500Medium,
    IBMPlexMono_600SemiBold,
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

  // Sprint 7: deep-link push taps via data.actionRoute. Covers cold
  // start (app killed → tap → launch + route) and warm-tap (app
  // backgrounded → tap → resume + route).
  const router = useRouter();

  // Push registration with the A-16 primer. A user who already granted
  // permission registers silently on every signed-in start, exactly as
  // before (the backend upserts on token). One whose permission is still
  // undetermined is never prompted cold: on first arrival at a home tab
  // they get the primer, which asks the OS only after "Continue". Denied
  // stays silent. The decision is `decidePushAction` (notification-primer).
  const pathname = usePathname();
  const atHome = isPrimerMoment(pathname);
  const primerOpening = useRef(false);
  const registered = useRef(false);
  useEffect(() => {
    if (session.status !== 'signed-in') {
      registered.current = false;
      primerOpening.current = false;
      return;
    }
    // One primer check per signed-in session, claimed synchronously so two
    // quick tab arrivals cannot both open it.
    const offerPrimer = atHome && !primerOpening.current;
    if (offerPrimer) primerOpening.current = true;
    void (async () => {
      const action = await resolvePushAction(offerPrimer);
      if (action === 'register' && !registered.current) {
        // Once per signed-in session, as before (not on every tab arrival).
        registered.current = true;
        void ensurePushRegistration();
      }
      if (action === 'show-primer') {
        router.push('/notification-primer' as never);
      }
    })();
  }, [session.status, atHome, router]);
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
          // Screens opt in to the native header with
          // <Stack.Screen options={{ headerShown: true, title }} /> (DESIGN.md:
          // the platform owns the navigation bar). These defaults make every
          // native header ON-SET: canvas background, no hairline under it until
          // content scrolls, ink back chevron, Plex titles.
          headerShown: false,
          contentStyle: { backgroundColor: theme.bg },
          headerStyle: { backgroundColor: theme.bg },
          headerShadowVisible: false,
          headerTintColor: theme.text.primary,
          headerTitleAlign: 'center',
          headerTitleStyle: {
            fontFamily: fontFamilyFor(uiLocale, '600'),
            fontSize: 17,
            color: theme.text.primary,
          },
          headerLargeTitleStyle: {
            fontFamily: fontFamilyFor(uiLocale, '700'),
            color: theme.text.primary,
          },
          headerLargeTitleShadowVisible: false,
          headerBackTitleStyle: { fontFamily: fontFamilyFor(uiLocale, '400'), fontSize: 17 },
          headerBackButtonDisplayMode: 'minimal',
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
        <Stack.Screen name="applications/[id]/notes" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
        <Stack.Screen name="saved-searches/edit" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
        <Stack.Screen name="projects/[id]/client-links/new" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
        <Stack.Screen name="projects/[id]/client-links" options={{ animation: FORWARD_ANIMATION }} />
        <Stack.Screen name="client-links/[id]" options={{ animation: FORWARD_ANIMATION }} />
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
        {/* Talent application status (T-11) and one tape request (T-14). */}
        <Stack.Screen name="my-applications/[id]" options={{ animation: FORWARD_ANIMATION }} />
        <Stack.Screen name="tape-requests/[id]" options={{ animation: FORWARD_ANIMATION }} />
        {/* Read-only trust sheet (P-12) and the notifications primer (A-16). */}
        <Stack.Screen name="trust-checks" options={{ presentation: 'modal' }} />
        <Stack.Screen
          name="notification-primer"
          options={{ presentation: 'fullScreenModal', animation: 'fade', gestureEnabled: false }}
        />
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
