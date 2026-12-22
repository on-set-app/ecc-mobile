import { Redirect } from 'expo-router';

import { LEGACY_AUTH_ROUTES } from '@/src/lib/auth-routes';
import { legacyAuthRedirect } from '@/src/lib/post-auth';

// Retired (B1, 2026-12-21): Sign up with email, folded into Create account.
export default function LegacyEmailSignupRedirect() {
  return <Redirect href={legacyAuthRedirect({ route: LEGACY_AUTH_ROUTES.EmailSignup }) as never} />;
}
