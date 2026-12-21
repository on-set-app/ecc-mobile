import { Redirect } from 'expo-router';

import { LEGACY_AUTH_ROUTES } from '@/src/lib/auth-routes';
import { legacyAuthRedirect } from '@/src/lib/post-auth';

// Retired (B1, 2026-12-21): Join as talent / producer. Create account
// takes its place; the type is chosen after sign-up.
export default function LegacyJoinRedirect() {
  return <Redirect href={legacyAuthRedirect({ route: LEGACY_AUTH_ROUTES.Join }) as never} />;
}
