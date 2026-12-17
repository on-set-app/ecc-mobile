import { Redirect, useLocalSearchParams } from 'expo-router';

import { LEGACY_AUTH_ROUTES } from '@/src/lib/auth-routes';
import { legacyAuthRedirect } from '@/src/lib/post-auth';

// Retired (2026-12-17): the email-code entry. An old link, or a flow left
// here by the previous build, goes to Sign in (Sign in intent) or Welcome.
export default function LegacyEmailRedirect() {
  const { intent, email } = useLocalSearchParams<{ intent?: string; email?: string }>();
  return <Redirect href={legacyAuthRedirect({ route: LEGACY_AUTH_ROUTES.Email, intent, email }) as never} />;
}
