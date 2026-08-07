import { Redirect } from 'expo-router';

import { Roles } from '@/src/shared/enums';
import { useSession } from '@/src/store/session';

export default function Index() {
  const session = useSession();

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
  // ON-SET Phase 8: a talent lands on Home, not on their own profile. The
  // producer keeps landing on /(tabs) (Me) — Phase 9 owns their home screen,
  // and Home is a talent-only route. Sending everyone to /(tabs)/hub via
  // initialRouteName was the alternative and would have dropped producers on
  // a screen that 403s.
  if (pair.user.role === Roles.TALENT) return <Redirect href="/(tabs)/hub" />;
  return <Redirect href="/(tabs)" />;
}
