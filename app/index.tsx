import { Redirect, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';

import { navTrace } from '@/src/lib/nav-trace';
import { View } from 'react-native';

import { ProfileCheckState } from '@/src/components/ProfileCheckState';
import { useTheme } from '@/src/design/theme';
import { AUTH_ROUTES, TALENT_ONBOARDING_ROUTE, VERIFY_EMAIL_ROUTE } from '@/src/lib/auth-routes';
import { talentProfileSetupRoute } from '@/src/lib/guardian-minors';
import { PRODUCER_ONBOARDING_ROUTE } from '@/src/lib/producer-onboarding-flow';
import { SIGNED_IN_STEPS, signedInStep } from '@/src/lib/post-auth';
import { SETUP_DONE_ROUTE } from '@/src/lib/setup-flow';
import { peekReturnPath, takeReturnPath } from '@/src/lib/return-path';
import { ROLE_PICKER_HREF, SIGNED_OUT_HREF, homeHrefForRole } from '@/src/lib/route-access';
import { Roles } from '@/src/shared/enums';
import { isEmailVerifyOffered } from '@/src/store/email-verify-offer';
import { getTalentOnboarding } from '@/src/store/onboarding';
import { isProducerOnboardingPending } from '@/src/store/producer-onboarding';
import { useGuardianMinors } from '@/src/store/public-features';
import { useSession } from '@/src/store/session';

export default function Index() {
  const session = useSession();
  const theme = useTheme();
  const guardianMinors = useGuardianMinors();
  // DIAGNOSTIC (navtrace): each time the root gate has focus (its Redirect then fires).
  useFocusEffect(
    useCallback(() => {
      navTrace('gate:focus', { status: session.status });
    }, [session.status]),
  );

  // A-01: never a blank white frame while the session or profile loads —
  // the canvas colour, so the gate is invisible in both themes.
  const holding = <View style={{ flex: 1, backgroundColor: theme.bg }} />;

  if (session.status === 'loading') return holding;
  // Signed out: Welcome, the photo slides (which slide it opens on is
  // src/lib/intro-gate.ts).
  if (session.status === 'signed-out') return <Redirect href={SIGNED_OUT_HREF as never} />;

  const { pair, profileStatus } = session;
  // B1, after sign-up: the name (null until saved, so closing the app there
  // does not skip it), the account type, then Verify email after a password
  // sign-up on this device (src/lib/post-auth.ts, signedInStep).
  const step = signedInStep({ user: pair.user, verifyOffered: isEmailVerifyOffered(pair.user.id) });
  if (step === SIGNED_IN_STEPS.Name) return <Redirect href={AUTH_ROUTES.Name as never} />;
  if (step === SIGNED_IN_STEPS.AccountType) return <Redirect href={ROLE_PICKER_HREF as never} />;
  if (step === SIGNED_IN_STEPS.VerifyEmail) return <Redirect href={VERIFY_EMAIL_ROUTE as never} />;
  // A launch with a remembered profile never waits here: the session opens
  // as 'present' and checks with the server behind it; an answer that
  // overturns it runs this gate again (src/lib/launch-recheck.ts). Only a
  // first launch, or one with nothing remembered, holds for the check.
  if (profileStatus === 'loading') return holding;
  if (profileStatus === 'error') return <ProfileCheckState failed />;
  if (profileStatus === 'missing') {
    // B7: a guardian account sets up its child's profile instead (only
    // while the guardian switch is on).
    if (pair.user.role === Roles.TALENT) {
      return <Redirect href={talentProfileSetupRoute(pair.user, guardianMinors) as never} />;
    }
    if (pair.user.role === Roles.PRODUCER) {
      return <Redirect href={PRODUCER_ONBOARDING_ROUTE as never} />;
    }
  }

  // T-05: a setup left after its profile was made (the talent's portfolio,
  // or Account ready for either role) used to land here, see a profile and
  // go home, skipping the rest. The talent's step and the producer's marker
  // are stored for the account until "Open ON-SET" on Account ready.
  const onboarding = getTalentOnboarding();
  if (pair.user.role === Roles.TALENT && onboarding !== null && onboarding.step > 0) {
    return <Redirect href={TALENT_ONBOARDING_ROUTE as never} />;
  }
  if (pair.user.role === Roles.PRODUCER && isProducerOnboardingPending()) {
    return <Redirect href={SETUP_DONE_ROUTE as never} />;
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
