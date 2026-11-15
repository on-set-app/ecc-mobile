import { useTranslation } from 'react-i18next';
import { ActivityIndicator, View } from 'react-native';

import { Button, Text } from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { space } from '@/src/design/tokens';
import { refreshProfileStatus } from '@/src/store/session';

/** A failed profile lookup is recoverable; it must not advance onboarding. */
export function ProfileCheckState({ failed = false }: { failed?: boolean }) {
  const { t } = useTranslation();
  const theme = useTheme();
  return (
    <View style={{ flex: 1, justifyContent: 'center', padding: space[6], gap: space[4], backgroundColor: theme.bg }}>
      {failed ? (
        <>
          <Text>{t('common.errorGeneric')}</Text>
          <Button label={t('common.retry')} onPress={() => void refreshProfileStatus()} />
        </>
      ) : <ActivityIndicator color={theme.text.primary} accessibilityLabel={t('common.loading')} />}
    </View>
  );
}
