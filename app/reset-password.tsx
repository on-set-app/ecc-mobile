import { Redirect, useLocalSearchParams } from 'expo-router';

import { resetPasswordHref } from '@/src/lib/reset-link';

// The reset email's universal link, https://on-set.app/reset-password?token=…
// (iOS associatedDomains, the Android intent filter), lands here: no screen of
// its own, the token is handed to /auth/reset-password (src/lib/reset-link.ts).
export default function ResetPasswordLink() {
  const { token } = useLocalSearchParams<{ token?: string | string[] }>();
  return <Redirect href={resetPasswordHref(token) as never} />;
}
