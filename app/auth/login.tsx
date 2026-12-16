import { Redirect, useLocalSearchParams } from 'expo-router';

import { AUTH_INTENTS, AUTH_ROUTES } from '@/src/lib/auth-routes';

// /auth/login was the returning-user screen. The route stays so an old link
// still lands on the email screen, as a sign-in, with the address it carried.
export default function LegacyLoginRedirect() {
  const { email } = useLocalSearchParams<{ email?: string }>();
  const params =
    typeof email === 'string' && email
      ? { intent: AUTH_INTENTS.SignIn, email }
      : { intent: AUTH_INTENTS.SignIn };
  return <Redirect href={{ pathname: AUTH_ROUTES.Email, params } as never} />;
}
