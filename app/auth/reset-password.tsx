import { Redirect } from 'expo-router';

import { AUTH_NOTICES, AUTH_ROUTES } from '@/src/lib/auth-routes';

// Retired (B1, 2026-12-21): the "set a new password" screen of the old reset
// link (`onset://auth/reset-password?token=…`). Reset works with a 6-digit
// code now: Forgot password, saying why. The token is not used.
export default function LegacyResetPasswordRedirect() {
  return (
    <Redirect href={{ pathname: AUTH_ROUTES.Forgot, params: { notice: AUTH_NOTICES.ResetLinkRetired } } as never} />
  );
}
