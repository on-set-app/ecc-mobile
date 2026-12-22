import { Redirect } from 'expo-router';

import { LEGACY_AUTH_ROUTES } from '@/src/lib/auth-routes';
import { legacyAuthRedirect } from '@/src/lib/post-auth';

// Retired (2026-12-17): the old account-type step before sign-up. Since B1
// the type is chosen after sign-up, on Choose your account (/role).
export default function LegacyAccountTypeRedirect() {
  return <Redirect href={legacyAuthRedirect({ route: LEGACY_AUTH_ROUTES.AccountType }) as never} />;
}
