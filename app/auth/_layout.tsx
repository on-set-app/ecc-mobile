import { Redirect, Stack } from 'expo-router';
import { View } from 'react-native';

import { useTheme } from '@/src/design/theme';
import { useSignedOutScreenGuard } from '@/src/lib/route-guard';

// Auth screens (email, code, account type, name) draw their own flow
// chrome (FunnelHeader). The canvas colour behind them avoids a white flash
// between pushes in dark mode.
//
// A signed-in user who lands here by deep link goes to the root gate, as the
// old /welcome did. Signing in on these screens does not trip the guard:
// completion leaves by itself (enterSignedIn).
export default function AuthLayout() {
  const theme = useTheme();
  const access = useSignedOutScreenGuard();
  if (access.kind === 'wait') return <View style={{ flex: 1, backgroundColor: theme.bg }} />;
  if (access.kind === 'redirect') return <Redirect href={access.href as never} />;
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
