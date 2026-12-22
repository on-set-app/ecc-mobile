import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { EmptyState, NativeHeader, Text } from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { space } from '@/src/design/tokens';

// =============================================================================
// Unknown route (N-08). Replaces Expo Router's English "Unmatched Route"
// page with ON-SET copy in the user's language: the title, then one card
// with what happened and the way home. The native bar carries Back when
// there is history (so the screen draws no second Back button). Home is `/`,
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
      <SafeAreaView edges={['bottom']} style={{ flex: 1, paddingHorizontal: space[4], paddingTop: space[2], gap: space[4] }}>
        <Text variant="title1" accessibilityRole="header">
          {t('common.notFoundScreen.title')}
        </Text>
        <EmptyState
          message={t('common.notFoundScreen.message')}
          action={{ label: t('common.notFoundScreen.home'), onPress: () => router.replace(HOME_HREF) }}
        />
      </SafeAreaView>
    </View>
  );
}
