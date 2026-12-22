import { Redirect } from 'expo-router';

import { AUTH_NOTICES, AUTH_ROUTES } from '@/src/lib/auth-routes';

// The old reset email's universal link, https://on-set.app/reset-password?token=…
// (iOS associatedDomains, the Android intent filter). B1 resets with a
// 6-digit code and no new links are sent, but a link emailed before it may
// still reach the app until the site stops claiming the path: it opens
// Forgot password, saying why. The token is not used.
export default function ResetPasswordLink() {
  return (
    <Redirect href={{ pathname: AUTH_ROUTES.Forgot, params: { notice: AUTH_NOTICES.ResetLinkRetired } } as never} />
  );
}
