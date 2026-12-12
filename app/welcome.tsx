import { Redirect } from 'expo-router';
import { View } from 'react-native';

import { useTheme } from '@/src/design/theme';
import { SIGNUP_ENTRY_ROUTE } from '@/src/lib/auth-routes';
import { useSession } from '@/src/store/session';

// /welcome was the pre-auth entry: a value carousel and two role cards. Both
// are superseded (round 4 set 2): the intro photos are their own screen, and
// the role is picked on /auth/account-type after the code, by new users only.
// The route stays for old links: signed out it lands on email entry, signed
// in on the root gate.
export default function LegacyWelcomeRedirect() {
  const session = useSession();
  const theme = useTheme();
  if (session.status === 'loading') return <View style={{ flex: 1, backgroundColor: theme.bg }} />;
  return <Redirect href={(session.status === 'signed-in' ? '/' : SIGNUP_ENTRY_ROUTE) as never} />;
}
