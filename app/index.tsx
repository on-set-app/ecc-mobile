import { Redirect } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { ProfileCheckState } from '@/src/components/ProfileCheckState';
import { useTheme } from '@/src/design/theme';
import { AUTH_ROUTES } from '@/src/lib/auth-routes';
import { isIntroSeen, isSignedOutSinceLaunch } from '@/src/lib/intro';
import { signedOutEntryRoute } from '@/src/lib/intro-gate';
import { PRODUCER_ONBOARDING_ROUTE, resumesProducerOnboarding } from '@/src/lib/producer-onboarding-flow';
import { accountHasNoName } from '@/src/lib/post-auth';
import { peekReturnPath, takeReturnPath } from '@/src/lib/return-path';
import { homeHrefForRole } from '@/src/lib/route-access';
import { Roles } from '@/src/shared/enums';
import { getTalentOnboarding } from '@/src/store/onboarding';
import { isProducerOnboardingPending } from '@/src/store/producer-onboarding';
import { useSession } from '@/src/store/session';

export default function Index() {
  const session = useSession();
  const theme = useTheme();

  // A-01: never a blank white frame while the session or profile loads —
  // the canvas colour, so the gate is invisible in both themes.
  const holding = <View style={{ flex: 1, backgroundColor: theme.bg }} />;

  if (session.status === 'loading') return holding;
  if (session.status === 'signed-out') {
    // A launch that is signed out from the start sees the intro photos (until
    // Skip or Get Started), then the entry screen with the Sign up / Sign in
    // choice; the account type is picked after the code, by new users only.
    // A session lost on the way goes straight to the entry
    // (src/lib/intro-gate.ts).
    const entry = signedOutEntryRoute({
      introSeen: isIntroSeen(),
      signedOutSinceLaunch: isSignedOutSinceLaunch(),
    });
    return <Redirect href={entry as never} />;
  }

  const { pair, profileStatus } = session;
  // A new account closed on the name step comes back to it: the name is
  // null in the stored session until the step saves it.
  if (accountHasNoName(pair.user)) return <Redirect href={AUTH_ROUTES.Name as never} />;
  if (!pair.user.roleConfirmed) return <Redirect href="/role" />;
  if (profileStatus === 'loading') return holding;
  if (profileStatus === 'error') return <ProfileCheckState failed />;
  if (profileStatus === 'missing') {
    if (pair.user.role === Roles.TALENT) return <Redirect href="/talent-onboarding" />;
    if (pair.user.role === Roles.PRODUCER) {
      return <Redirect href={PRODUCER_ONBOARDING_ROUTE as never} />;
    }
  }

  // T-05: a refresh (or the OS reclaiming the app) part-way through the
  // talent wizard used to land here, see a profile, and drop the user on
  // Home — silently skipping photos and verification with nothing offering
  // to resume. Step 0 is Basics, which creating the profile already got
  // past, so only a later step is worth going back for.
  const onboarding = getTalentOnboarding();
  if (pair.user.role === Roles.TALENT && onboarding !== null && onboarding.step > 0) {
    return <Redirect href={'/talent-onboarding' as never} />;
  }

  // Round 4 set 2: the producer's profile is created before the wizard's
  // last step (the verification landing), so an app closed on that step
  // came back here, saw a profile, and skipped it. The step is remembered
  // for this account until Start or Later is pressed.
  if (resumesProducerOnboarding({ role: pair.user.role, pending: isProducerOnboardingPending() })) {
    return <Redirect href={PRODUCER_ONBOARDING_ROUTE as never} />;
  }

  // Only now, with the account type confirmed and a profile in place, is the
  // user actually able to open the screen they deep-linked to. Consuming it
  // any earlier would fire the redirect mid-onboarding and lose it — so the
  // consume lives in a child that only mounts past every gate.
  return <PostGateRedirect homeHref={homeHrefForRole(pair.user.role)} />;
}

/**
 * Q2.5 (T-11): where the user was heading before the route guard bounced
 * them to the sign-in entry, else their home. Lazy state (not a ref read during
 * render) keeps the one-shot consume stable across re-renders.
 *
 * A talent's home is Home (Today), a producer's is Projects: the first tab
 * of each role's bar (homeHrefForRole).
 */
function PostGateRedirect({ homeHref }: { homeHref: string }) {
  // Peek during render (pure, StrictMode-safe), consume after commit.
  const [returnPath] = useState(() => peekReturnPath());
  useEffect(() => {
    takeReturnPath();
  }, []);
  return <Redirect href={(returnPath ?? homeHref) as never} />;
}
