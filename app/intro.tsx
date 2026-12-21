import { Redirect } from 'expo-router';

import { LEGACY_AUTH_ROUTES } from '@/src/lib/auth-routes';
import { legacyAuthRedirect } from '@/src/lib/post-auth';

// Retired (B1, 2026-12-21): the photo slides, now part of Welcome.
// An old link or a build that opened /intro lands on Welcome.
export default function LegacyIntroRedirect() {
  return <Redirect href={legacyAuthRedirect({ route: LEGACY_AUTH_ROUTES.Intro }) as never} />;
}
