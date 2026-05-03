import { Redirect } from 'expo-router';

import { Roles } from '@/src/shared/enums';
import { useSession } from '@/src/store/session';

export default function Index() {
  const session = useSession();

  if (session.status === 'loading') return null;
  if (session.status === 'signed-out') {
    return session.onboarded ? <Redirect href="/role-splash" /> : <Redirect href="/onboarding" />;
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
