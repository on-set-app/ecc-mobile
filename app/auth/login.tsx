import { Redirect, useLocalSearchParams } from 'expo-router';

import { LEGACY_AUTH_ROUTES } from '@/src/lib/auth-routes';
import { legacyAuthRedirect } from '@/src/lib/post-auth';

// /auth/login was the returning-user screen. The route stays so an old link
// lands on Sign in, with the address it carried.
export default function LegacyLoginRedirect() {
  const { email } = useLocalSearchParams<{ email?: string }>();
  return <Redirect href={legacyAuthRedirect({ route: LEGACY_AUTH_ROUTES.Login, email }) as never} />;
}
