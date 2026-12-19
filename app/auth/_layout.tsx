import { Redirect, Stack, useGlobalSearchParams, useRouter, useSegments } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { useTheme } from '@/src/design/theme';
import { authStackAccess, authStackScreen } from '@/src/lib/auth-stack-access';
import { accountHasNoName } from '@/src/lib/post-auth';
import { resetPasswordHref } from '@/src/lib/reset-link';
import { SIGNED_IN_GATE_HREF, sessionStatusOnArrival } from '@/src/lib/route-access';
import { signOutThenOpen } from '@/src/lib/sign-out';
import { ResetSignOutPrompt } from '@/src/screens/auth/ResetSignOutPrompt';
import { useSession } from '@/src/store/session';

// Auth screens (join, email sign-up, sign in, reset, name) draw their own
// flow chrome (FunnelHeader). The canvas colour behind them avoids a white flash
// between pushes in dark mode.
//
// Who may see them is decided in src/lib/auth-stack-access.ts: a signed-in
// user who lands here by deep link goes to the root gate, except on the name
// step (the gate sends a session with no name there) and on a reset link,
// which first asks to sign out. Signing in on these screens does not trip the
// guard: the status is latched on arrival, and completion leaves by itself
// (enterSignedIn, or the name step).
export default function AuthLayout() {
  const theme = useTheme();
  const router = useRouter();
  const session = useSession();
  const segments = useSegments();
  const { token } = useGlobalSearchParams<{ token?: string | string[] }>();
  const [latched, setLatched] = useState(session.status);
  const onArrival = sessionStatusOnArrival(latched, session.status);
  if (onArrival !== latched) setLatched(onArrival);
  // Read once, with the status: saving the name on the step must not turn
  // this layout into a redirect under it (the step leaves by itself).
  const noNameNow = session.status === 'signed-in' && accountHasNoName(session.pair.user);
  const [noNameOnArrival, setNoNameOnArrival] = useState<boolean | null>(
    session.status === 'loading' ? null : noNameNow,
  );
  if (noNameOnArrival === null && session.status !== 'loading') setNoNameOnArrival(noNameNow);
  const access = authStackAccess({
    statusOnArrival: onArrival,
    screen: authStackScreen(segments[segments.length - 1]),
    noNameOnArrival: noNameOnArrival ?? false,
  });

  if (access.kind === 'wait') return <View style={{ flex: 1, backgroundColor: theme.bg }} />;
  if (access.kind === 'redirect') return <Redirect href={access.href as never} />;
  if (access.kind === 'confirmResetSignOut') {
    return (
      <ResetSignOutPrompt
        email={session.status === 'signed-in' ? (session.pair.user.email ?? null) : null}
        onSignOut={() => signOutThenOpen(router, resetPasswordHref(token))}
        onCancel={() => {
          if (router.canGoBack()) router.back();
          else router.replace(SIGNED_IN_GATE_HREF as never);
        }}
      />
    );
  }
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        animation: 'slide_from_right',
        contentStyle: { backgroundColor: theme.bg },
      }}
    />
  );
}
