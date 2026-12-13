import { Redirect, useLocalSearchParams } from 'expo-router';

import { SIGNUP_ENTRY_ROUTE } from '@/src/lib/auth-routes';

// /auth/login was the returning-user screen. Sign-in and sign-up now start on
// the one email screen (round 4 set 2); the route stays so an old link still
// lands there, with the address it carried.
export default function LegacyLoginRedirect() {
  const { email } = useLocalSearchParams<{ email?: string }>();
  return (
    <Redirect
      href={
        (typeof email === 'string' && email
          ? { pathname: SIGNUP_ENTRY_ROUTE, params: { email } }
          : SIGNUP_ENTRY_ROUTE) as never
      }
    />
  );
}
