import { Redirect, useLocalSearchParams } from 'expo-router';

import { LEGACY_AUTH_ROUTES } from '@/src/lib/auth-routes';
import { legacyAuthRedirect } from '@/src/lib/post-auth';

// Retired (2026-12-17): the six-digit code screen. Sign in (Sign in intent,
// with the address it carried) or Welcome.
export default function LegacyVerifyRedirect() {
  const { intent, email } = useLocalSearchParams<{ intent?: string; email?: string }>();
  return <Redirect href={legacyAuthRedirect({ route: LEGACY_AUTH_ROUTES.Verify, intent, email }) as never} />;
}
