import { Redirect } from 'expo-router';

import { LEGACY_AUTH_ROUTES } from '@/src/lib/auth-routes';
import { legacyAuthRedirect } from '@/src/lib/post-auth';

// Retired (2026-12-17): the account-type step. Welcome's Join as talent /
// Join as producer replace it.
export default function LegacyAccountTypeRedirect() {
  return <Redirect href={legacyAuthRedirect({ route: LEGACY_AUTH_ROUTES.AccountType }) as never} />;
}
