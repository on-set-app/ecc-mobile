import { Stack as RouterStack, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { Button, ScreenShell, Stack, Text } from '@/src/design/components';
import { space } from '@/src/design/tokens';
import { safeBack } from '@/src/lib/safe-back';

// =============================================================================
// Unknown route (N-8). Replaces Expo Router's English "Unmatched Route"
// page with ON-SET copy in the user's language: what happened, then Back
// (when there is history) and Home. Home is `/`, which routes by session.
// =============================================================================

const HOME_HREF = '/';

export default function NotFoundScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const canGoBack = router.canGoBack();

  return (
    <ScreenShell>
      <RouterStack.Screen options={{ headerShown: false, title: t('common.notFoundScreen.title') }} />
      <View
        style={{
          flex: 1,
          justifyContent: 'center',
          paddingHorizontal: space[5],
        }}
      >
        <Stack gap={3}>
          <Text variant="displayLg" accessibilityRole="header">
            {t('common.notFoundScreen.title')}
          </Text>
          <Text variant="body" tone="secondary">
            {t('common.notFoundScreen.body')}
          </Text>
        </Stack>
        <View style={{ height: space[8] }} />
        <Stack gap={3}>
          <Button
            label={t('common.notFoundScreen.home')}
            variant="primary"
            size="lg"
            fullWidth
            onPress={() => router.replace(HOME_HREF)}
          />
          {canGoBack ? (
            <Button
              label={t('common.back')}
              variant="secondary"
              size="lg"
              fullWidth
              onPress={() => safeBack(router, HOME_HREF)}
            />
          ) : null}
        </Stack>
      </View>
    </ScreenShell>
  );
}
