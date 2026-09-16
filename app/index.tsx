import { Redirect } from 'expo-router';
import { useRef } from 'react';

import { takeReturnPath } from '@/src/lib/return-path';
import { homeHrefForRole } from '@/src/lib/route-access';
import { Roles } from '@/src/shared/enums';
import { getTalentOnboarding } from '@/src/store/onboarding';
import { useSession } from '@/src/store/session';

export default function Index() {
  const session = useSession();
  // Q2.5 (T-11): where the user was heading before the route guard bounced
  // them to /welcome. Read lazily — `undefined` means "not looked yet" — so
  // the one-shot consume survives the re-renders this screen goes through
  // while the session and profile resolve.
  const returnPath = useRef<string | null | undefined>(undefined);

  if (session.status === 'loading') return null;
  if (session.status === 'signed-out') {
    // Phase 3: every signed-out user lands on /welcome (hero + carousel +
    // account-type cards). The legacy `onboarded` fork is gone; the flag is
    // still written elsewhere and removing it is deferred cleanup.
    return <Redirect href={'/welcome' as never} />;
  }

  const { pair, profileStatus } = session;
  if (!pair.user.roleConfirmed) return <Redirect href="/role" />;
  if (profileStatus === 'loading') return null;
  if (profileStatus === 'missing') {
    if (pair.user.role === Roles.TALENT) return <Redirect href="/talent-onboarding" />;
    if (pair.user.role === Roles.PRODUCER) {
      return <Redirect href={'/producer-onboarding' as never} />;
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

  // Only now, with the account type confirmed and a profile in place, is the
  // user actually able to open the screen they deep-linked to. Consuming it
  // any earlier would fire the redirect mid-onboarding and lose it.
  if (returnPath.current === undefined) returnPath.current = takeReturnPath();
  if (returnPath.current) return <Redirect href={returnPath.current as never} />;

  // ON-SET Phase 8: a talent lands on Home, not on their own profile. The
  // producer keeps landing on /(tabs) (Me) — Phase 9 owns their home screen,
  // and Home is a talent-only route. Sending everyone to /(tabs)/hub via
  // initialRouteName was the alternative and would have dropped producers on
  // a screen that 403s.
  return <Redirect href={homeHrefForRole(pair.user.role) as never} />;
}
