import { Stack } from 'expo-router';

import { useTheme } from '@/src/design/theme';

// Auth screens (email, code, account type, name) draw their own flow
// chrome (FunnelHeader). The canvas colour behind them avoids a white flash
// between pushes in dark mode.
export default function AuthLayout() {
  const theme = useTheme();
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
