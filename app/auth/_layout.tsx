import { Stack } from 'expo-router';

import { PrelaunchRoleProvider } from '@/src/store/prelaunchRoleContext';

export default function AuthLayout() {
  return (
    <PrelaunchRoleProvider>
      <Stack
        screenOptions={{
          headerShown: false,
          animation: 'slide_from_right',
        }}
      />
    </PrelaunchRoleProvider>
  );
}
