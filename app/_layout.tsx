import {
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
  useFonts,
} from '@expo-google-fonts/inter';
import {
  IBMPlexSansArabic_400Regular,
  IBMPlexSansArabic_500Medium,
  IBMPlexSansArabic_600SemiBold,
  IBMPlexSansArabic_700Bold,
} from '@expo-google-fonts/ibm-plex-sans-arabic';
import { DarkTheme, DefaultTheme, ThemeProvider } from 'expo-router/react-navigation';
import { Stack, useNavigationContainerRef, usePathname, useRouter } from 'expo-router';

import { describeNavState, navTrace } from '@/src/lib/nav-trace';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AppState, Platform, View } from 'react-native';
import { KeyboardProvider } from 'react-native-keyboard-controller';
import 'react-native-reanimated';
import { SafeAreaProvider } from 'react-native-safe-area-context';

// Side effect: asks the system for Reduce Transparency at app start, so the
// tab bar's first frame already knows whether to draw glass or the canvas.
import '@/hooks/use-reduce-transparency';
import { AccessibilitySettingsProvider } from '@/hooks/use-accessibility-settings';
import { ConfirmSheetProvider, ToastProvider } from '@/src/design/components';
import { ThemePreferenceProvider, useTheme } from '@/src/design/theme';
import { color, fontFamilyFor } from '@/src/design/tokens';
import { setAccountTypeRequiredHandler } from '@/src/lib/account-type-required';
import { hydrateIntroSeen, noteSessionStatus } from '@/src/lib/intro';
import { clearLegacyMotionEffects } from '@/src/lib/legacy-motion-effects';
import { clearLegacyTakes } from '@/src/lib/legacy-takes-device';
import { NOTIFICATION_PRIMER_ROUTE, isPrimerMoment } from '@/src/lib/notification-primer';
import { useAppBadgeSync } from '@/src/lib/use-app-badge-sync';
import { ensurePushRegistration, resolvePushAction } from '@/src/lib/push-registration';
import { usePushTapHandler } from '@/src/lib/push-tap-handler';
import { useWatchPushPermission } from '@/src/lib/use-push-permission';
import { getSyncedLocale, setSyncedLocale, shouldSyncLocale } from '@/src/lib/locale-preference';
import { setUserLocale } from '@/src/lib/users-client';
import { commitDecisionsWhenBackgrounded } from '@/src/lib/applicant-decision';
import { appDeferredCommits } from '@/src/lib/deferred-commit';
import { SIGNED_IN_GATE_HREF } from '@/src/lib/route-access';
import { hydrateEmailVerifyOffer } from '@/src/store/email-verify-offer';
import { useLaunchRecheck } from '@/src/lib/launch-recheck';
import { getSessionStatus, hydrateSession, markAccountTypeRequired, useSession } from '@/src/store/session';
import {
  hydrateProducerAccountTypes,
  refreshProducerAccountTypes,
} from '@/src/store/producer-account-types';
import { hydrateProjectTypes, refreshProjectTypes } from '@/src/store/project-types';
import { refreshPublicFeatures } from '@/src/store/public-features';
import { hydrateSkillTaxonomy, refreshSkillTaxonomy } from '@/src/store/skill-taxonomy';
import { hydrateLocale } from '@/src/i18n';
import { forwardAnimationFor } from '@/src/i18n/direction';
import { useLayoutDirection } from '@/src/i18n/layout-direction-context';
import { LayoutDirectionProvider } from '@/src/i18n/LayoutDirectionProvider';
import { NavScreenLayout } from '@/src/screens/navigation/NavScreenTabBar';

// Hold the splash screen until both:
//   1. The session is hydrated (so we don't bounce off the sign-in entry)
//   2. The faces are loaded (so we don't flash the system font): Inter for
//      Latin script and digits, IBM Plex Sans Arabic for Arabic. Only the
//      weights the type ramp uses are loaded.
SplashScreen.preventAutoHideAsync().catch(() => {
  // No-op: a stale splash lock can throw on Fast Refresh; safe to ignore.
});

export const unstable_settings = {
  anchor: 'index',
};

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

  const [fontsLoaded] = useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
    IBMPlexSansArabic_400Regular,
    IBMPlexSansArabic_500Medium,
    IBMPlexSansArabic_600SemiBold,
    IBMPlexSansArabic_700Bold,
  });

  useEffect(() => {
    // Session hydration restores only that account’s onboarding progress
    // before the routing gate renders.
    // The stored language is applied before the splash hides, so a user who
    // picked English never sees a frame of the device language.
    // The skills taxonomy's persisted copy is a local read, so skill labels
    // never flash from the bundled seed to the admin's current wording.
    // The intro-seen flag is read here too, so the gate can decide in render,
    // and the hydrated session status is noted at once: a session that
    // expires while the splash is up is not a signed-out launch (intro-gate).
    // allSettled: one hydrator failing must not open the gate while the
    // others (the intro flag among them) are still reading.
    Promise.allSettled([
      hydrateSession().then(() => noteSessionStatus(getSessionStatus())),
      hydrateLocale(),
      hydrateSkillTaxonomy(),
      hydrateProducerAccountTypes(),
      hydrateProjectTypes(),
      hydrateIntroSeen(),
      // B1: "Verify your email" still offered after a password sign-up here.
      hydrateEmailVerifyOffer(),
    ]).then(() => setSessionReady(true));
    // The network check never holds the splash; it waits for the local read
    // itself and keeps the current copy on any failure.
    void refreshSkillTaxonomy();
    void refreshProducerAccountTypes();
    void refreshProjectTypes();
    // B7: the guardian switch, off until the server says on.
    void refreshPublicFeatures();
  }, []);

  // Every later status feeds the intro gate's launch latch too: a sign-in
  // ends the signed-out launch for the rest of the run.
  useEffect(() => {
    noteSessionStatus(session.status);
  }, [session.status]);

  // B7: a sign-in reads the switches again (an answer under a minute old
  // serves, as the server caches it): the account type picker and the
  // guardian setup follow them.
  const signedInUserId = session.status === 'signed-in' ? session.pair.user.id : null;
  useEffect(() => {
    if (signedInUserId) void refreshPublicFeatures();
  }, [signedInUserId]);

  // B7: and so does coming back to the app, on the same one-minute cache.
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      navTrace('appState', { state });
      if (state === 'active') void refreshPublicFeatures();
    });
    return () => subscription.remove();
  }, []);

  // A producer's held "Not this time" (applicant page) must go through: when
  // the app leaves the foreground it is sent at once rather than left to a
  // timer the system may never let fire.
  useEffect(() => commitDecisionsWhenBackgrounded(AppState, appDeferredCommits), []);

  // Old builds left recorded self-tape takes on the device. Delete them once
  // per launch, after the first frame so startup never waits on the disk.
  // Old builds also stored an in-app Motion effects switch; motion follows
  // only the system Reduce Motion setting now, so its key goes too.
  useEffect(() => {
    const timer = setTimeout(() => {
      clearLegacyTakes();
      void clearLegacyMotionEffects();
    }, 0);
    return () => clearTimeout(timer);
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

  // B1: any call answered 403 ACCOUNT_TYPE_REQUIRED means the account has
  // no type yet: the session says so, and the root gate opens Choose your
  // account (src/lib/account-type-required.ts). A refusal made with an
  // older token (the type was chosen since), or one that finds the session
  // typeless already, changes nothing and moves nobody.
  // The launch opened from the remembered profile answer: when the server's
  // answer overturns it (no profile now, another account), the gate runs
  // again (src/lib/launch-recheck.ts).
  useLaunchRecheck(session, router);

  useEffect(() => {
    setAccountTypeRequiredHandler(async (refusedAccessToken) => {
      if (!(await markAccountTypeRequired(refusedAccessToken))) return;
      if (router.canDismiss()) router.dismissAll();
      router.replace(SIGNED_IN_GATE_HREF as never);
    });
    return () => setAccountTypeRequiredHandler(null);
  }, [router]);

  // Push registration with the A-16 primer. A user who already granted
  // permission registers silently on every signed-in start, exactly as
  // before (the backend upserts on token). One whose permission is still
  // undetermined is never prompted cold: on first arrival at a home tab
  // they get the primer, which asks the OS only after "Continue". Denied
  // stays silent. The decision is `decidePushAction` (notification-primer).
  const pathname = usePathname();
  const atHome = isPrimerMoment(pathname);
  // DIAGNOSTIC (navtrace): every path and navigation state change.
  useEffect(() => {
    navTrace('path', { pathname });
  }, [pathname]);
  const navRef = useNavigationContainerRef();
  useEffect(() => {
    return navRef.addListener('state', (e) => {
      navTrace('state', { nav: describeNavState(e.data.state as never) });
    });
  }, [navRef]);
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
    navTrace('primer:check', { atHome, offerPrimer });
    void (async () => {
      const action = await resolvePushAction(offerPrimer);
      navTrace('primer:action', { action, offerPrimer });
      if (action === 'register' && !registered.current) {
        // Once per signed-in session, as before (not on every tab arrival).
        registered.current = true;
        void ensurePushRegistration();
      }
      if (action === 'show-primer') {
        navTrace('primer:push');
        router.push(NOTIFICATION_PRIMER_ROUTE as never);
      }
    })();
  }, [session.status, atHome, router]);
  usePushTapHandler(router);
  // App-icon badge (C1): synced on start and on foreground, cleared on sign-out.
  useAppBadgeSync(session.status);
  // C2: re-check the OS permission on every return to the foreground, and
  // register the device the moment notifications are switched on.
  useWatchPushPermission(session.status === 'signed-in');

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
    {/* The keyboard rule's engine (KeyboardAvoider, KeyboardScrollView). */}
    <KeyboardProvider>
    <AccessibilitySettingsProvider>
    <ThemeProvider value={navTheme}>
      <LayoutDirectionProvider>
      <ToastProvider>
      <ConfirmSheetProvider>
        <RootStack />
      </ConfirmSheetProvider>
      </ToastProvider>
      </LayoutDirectionProvider>
      <StatusBar style={isDark ? 'light' : 'dark'} />
    </ThemeProvider>
    </AccessibilitySettingsProvider>
    </KeyboardProvider>
    </SafeAreaProvider>
  );
}

/**
 * The root native stack. Rendered inside LayoutDirectionProvider so the push
 * animation follows the language at runtime (it used to be computed once at
 * module load, which is why switching language needed a reload).
 */
function RootStack() {
  const theme = useTheme();
  const { i18n } = useTranslation();
  const uiLocale = i18n.language === 'en' ? 'en' : 'ar';
  const forwardAnimation = forwardAnimationFor(useLayoutDirection(), Platform.OS);

  return (
    <Stack
      // The screens one step in from a tab keep the tab bar (DESIGN.md,
      // Navigation): NavScreenLayout draws it over them and leaves every
      // other screen as it is.
      screenLayout={({ route, children }) => (
        <NavScreenLayout routeName={route.name}>{children}</NavScreenLayout>
      )}
      screenOptions={{
        // Screens opt in to the native header with
        // <Stack.Screen options={{ headerShown: true, title }} /> (DESIGN.md:
        // the platform owns the navigation bar). These defaults make every
        // native header ON-SET: canvas background, no hairline under it until
        // content scrolls, ink back chevron, the app's own title face.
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
      {/* The signed-out entry: the photo slides, Get started and Sign in. */}
      <Stack.Screen name="welcome" options={{ animation: 'fade' }} />
      {/* Retired sign-up steps: redirects into the talent setup. */}
      <Stack.Screen name="funnel/cats" options={{ animation: 'none' }} />
      <Stack.Screen name="funnel/skills" options={{ animation: 'none' }} />
      <Stack.Screen name="legal" options={{ animation: forwardAnimation }} />
      <Stack.Screen name="auth" />
      <Stack.Screen name="role" options={{ animation: 'fade', gestureEnabled: false }} />
      <Stack.Screen name="verify-email" options={{ animation: forwardAnimation, gestureEnabled: false }} />
      <Stack.Screen name="talent-onboarding" options={{ animation: forwardAnimation }} />
      <Stack.Screen name="guardian-setup" options={{ animation: forwardAnimation, gestureEnabled: false }} />
      <Stack.Screen name="producer-onboarding" options={{ animation: forwardAnimation }} />
      <Stack.Screen name="setup-done" options={{ animation: 'fade', gestureEnabled: false }} />
      <Stack.Screen name="profile-edit" options={{ animation: forwardAnimation }} />
      <Stack.Screen name="profile-basics" options={{ animation: forwardAnimation }} />
      <Stack.Screen name="profile-about" options={{ animation: forwardAnimation }} />
      <Stack.Screen name="profile-skills-languages" options={{ animation: forwardAnimation }} />
      <Stack.Screen name="profile-look" options={{ animation: forwardAnimation }} />
      <Stack.Screen name="profile-work" options={{ animation: forwardAnimation }} />
      <Stack.Screen name="profile-work-types" options={{ animation: forwardAnimation }} />
      <Stack.Screen name="profile-playing-age" options={{ animation: forwardAnimation }} />
      <Stack.Screen name="profile-training" options={{ animation: forwardAnimation }} />
      <Stack.Screen name="profile-brands" options={{ animation: forwardAnimation }} />
      <Stack.Screen name="profile-not-open-to" options={{ animation: forwardAnimation }} />
      <Stack.Screen name="profile-measurements" options={{ animation: forwardAnimation }} />
      <Stack.Screen name="profile-availability" options={{ animation: forwardAnimation }} />
      <Stack.Screen name="profile-intro-video" options={{ animation: forwardAnimation }} />
      <Stack.Screen name="profile-media" options={{ animation: forwardAnimation }} />
      <Stack.Screen name="profile-skills" options={{ animation: forwardAnimation }} />
      <Stack.Screen name="profile-look-details" options={{ animation: forwardAnimation }} />
      <Stack.Screen name="profile-work-preferences" options={{ animation: forwardAnimation }} />
      <Stack.Screen name="profile-specialties" options={{ animation: forwardAnimation }} />
      <Stack.Screen name="producer-profile-edit" options={{ animation: forwardAnimation }} />
      {/* Verification: the status pages and the producer form are pushed pages. */}
      <Stack.Screen name="verify-producer/index" options={{ animation: forwardAnimation }} />
      <Stack.Screen name="verify-producer/submit" options={{ animation: forwardAnimation }} />
      <Stack.Screen name="verify-producer/identity" options={{ animation: forwardAnimation }} />
      <Stack.Screen name="verify-identity/index" options={{ animation: forwardAnimation }} />
      <Stack.Screen name="verify-identity/start" options={{ animation: forwardAnimation }} />
      <Stack.Screen name="projects/new" options={{ animation: forwardAnimation }} />
      <Stack.Screen name="projects/[id]/index" options={{ animation: forwardAnimation }} />
      <Stack.Screen name="projects/[id]/details" options={{ animation: forwardAnimation }} />
      <Stack.Screen name="projects/[id]/edit" options={{ animation: forwardAnimation }} />
      <Stack.Screen name="projects/[id]/settings" options={{ animation: forwardAnimation }} />
      <Stack.Screen name="projects/[id]/logistics" options={{ animation: forwardAnimation }} />
      <Stack.Screen name="projects/[id]/roles" options={{ animation: forwardAnimation }} />
      <Stack.Screen name="projects/[id]/review" options={{ animation: forwardAnimation }} />
      <Stack.Screen name="projects/[id]/submitted" options={{ animation: 'fade', gestureEnabled: false }} />
      <Stack.Screen name="projects/[id]/applications" options={{ animation: forwardAnimation }} />
      <Stack.Screen name="applications/[id]" options={{ animation: forwardAnimation }} />
      <Stack.Screen name="applications/[id]/notes" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
      <Stack.Screen name="projects/[id]/client-links/new" options={{ animation: forwardAnimation }} />
      <Stack.Screen name="projects/[id]/client-links" options={{ animation: forwardAnimation }} />
      <Stack.Screen name="projects/[id]/team" options={{ animation: forwardAnimation }} />
      <Stack.Screen name="project-invites" options={{ animation: forwardAnimation }} />
      <Stack.Screen name="client-links/[id]" options={{ animation: forwardAnimation }} />
      <Stack.Screen name="bookings/[id]" options={{ animation: forwardAnimation }} />
      {/* Talent: booked after accepting an offer, and reviewing a completed shoot. */}
      <Stack.Screen name="bookings/[id]/accepted" options={{ animation: 'fade', gestureEnabled: false }} />
      <Stack.Screen name="bookings/[id]/review" options={{ animation: forwardAnimation }} />
      <Stack.Screen name="threads/[id]" options={{ animation: forwardAnimation }} />
      <Stack.Screen
        name="profiles/talent/[id]/index"
        options={{ animation: forwardAnimation }}
      />
      <Stack.Screen
        name="profiles/talent/[id]/credits"
        options={{ animation: forwardAnimation }}
      />
      <Stack.Screen
        name="profiles/producer/[id]/index"
        options={{ animation: forwardAnimation }}
      />
      <Stack.Screen
        name="notifications/index"
        options={{ animation: forwardAnimation }}
      />
      <Stack.Screen name="profile-complete" options={{ animation: forwardAnimation }} />
      <Stack.Screen name="reminders" options={{ animation: forwardAnimation }} />
      <Stack.Screen name="settings" options={{ animation: forwardAnimation }} />
      {/* One step in from Settings: privacy and safety, help, a concern, sign out. */}
      <Stack.Screen name="privacy" options={{ animation: forwardAnimation }} />
      <Stack.Screen name="support" options={{ animation: forwardAnimation }} />
      <Stack.Screen name="report" options={{ animation: forwardAnimation }} />
      <Stack.Screen name="sign-out" options={{ animation: forwardAnimation }} />
      {/* Your agreements: the stored ticks, read-only. */}
      <Stack.Screen name="agreements" options={{ animation: forwardAnimation }} />
      {/* Talent referral program: Invite friends, and the invite link (no screen of its own). */}
      <Stack.Screen name="invite-friends" options={{ animation: forwardAnimation }} />
      <Stack.Screen name="i/[code]" options={{ animation: 'none' }} />
      {/* Talent: My applications and Invitations (reached from Roles and Today), and one application's status. */}
      <Stack.Screen name="my-applications/index" options={{ animation: forwardAnimation }} />
      <Stack.Screen name="invitations" options={{ animation: forwardAnimation }} />
      <Stack.Screen name="my-applications/[id]" options={{ animation: forwardAnimation }} />
      {/* Retired self-tape links: redirects to Applications, no screen of their own. */}
      <Stack.Screen name="tapes/index" options={{ animation: 'none' }} />
      <Stack.Screen name="tapes/[...rest]" options={{ animation: 'none' }} />
      <Stack.Screen name="tape-requests/index" options={{ animation: 'none' }} />
      <Stack.Screen name="tape-requests/[...rest]" options={{ animation: 'none' }} />
      {/* Retired saved-search links: redirects to Saved roles, no screen of their own. */}
      <Stack.Screen name="saved-searches/index" options={{ animation: 'none' }} />
      <Stack.Screen name="saved-searches/[...rest]" options={{ animation: 'none' }} />
      {/* Retired plan links (plans are hidden): redirects to Settings, no screen of their own. */}
      <Stack.Screen name="plan/index" options={{ animation: 'none' }} />
      <Stack.Screen name="plan/[...rest]" options={{ animation: 'none' }} />
      {/* Read-only trust sheet (P-12) and the notifications primer (A-16). */}
      {/* Retired trust checks page: redirects to a profile, no screen of its own. */}
      <Stack.Screen name="trust-checks" options={{ animation: 'none' }} />
      <Stack.Screen
        name="notification-primer"
        options={{ presentation: 'fullScreenModal', animation: 'fade', gestureEnabled: false }}
      />
      <Stack.Screen name="roles/[id]" options={{ animation: forwardAnimation }} />
      {/* Applying to a role, and the confirmation that replaces it. */}
      <Stack.Screen name="roles/[id]/apply" options={{ animation: forwardAnimation }} />
      <Stack.Screen name="roles/[id]/applied" options={{ animation: 'fade', gestureEnabled: false }} />
      {/* The talent's project page (round 4, "Project page B"). */}
      <Stack.Screen name="roles/project/[id]" options={{ animation: forwardAnimation }} />
      <Stack.Screen name="projects/[id]/role-builder" options={{ animation: forwardAnimation }} />
      <Stack.Screen name="(tabs)" />
    </Stack>
  );
}
