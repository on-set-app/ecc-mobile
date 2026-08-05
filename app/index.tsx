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
  return <Redirect href="/(tabs)" />;
}
