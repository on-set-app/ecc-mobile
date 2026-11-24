import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button, NativeHeader, Stack, Text } from '@/src/design/components';
import { WithPageIllustration } from '@/src/design/illustrations/PageIllustration';
import { useTheme } from '@/src/design/theme';
import { space } from '@/src/design/tokens';

// =============================================================================
// Unknown route (N-08). Replaces Expo Router's English "Unmatched Route"
// page with ON-SET copy in the user's language: what happened, then Home.
// ON-SET 2: the native bar carries Back when there is history (so the screen
// no longer draws a second Back button); Home is the one action. Home is `/`,
// which routes by session and role.
// =============================================================================

const HOME_HREF = '/';

export default function NotFoundScreen() {
  const { t, i18n } = useTranslation();
  const theme = useTheme(i18n.language === 'en' ? 'en' : 'ar');
  const router = useRouter();

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <NativeHeader title="" />
      <SafeAreaView edges={['bottom']} style={{ flex: 1 }}>
        <View style={{ flex: 1, justifyContent: 'center', paddingHorizontal: space[4] }}>
          <WithPageIllustration kind="location-flag">
            <Stack gap={2}>
              <Text variant="title1" accessibilityRole="header">
                {t('common.notFoundScreen.title')}
              </Text>
              <Text variant="body" tone="secondary">
                {t('common.notFoundScreen.body')}
              </Text>
            </Stack>
          </WithPageIllustration>
        </View>
        <View style={{ paddingHorizontal: space[4], paddingBottom: space[4] }}>
          <Button
            label={t('common.notFoundScreen.home')}
            variant="primary"
            size="lg"
            fullWidth
            onPress={() => router.replace(HOME_HREF)}
          />
        </View>
      </SafeAreaView>
    </View>
  );
}
