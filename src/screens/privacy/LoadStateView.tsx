import { useTranslation } from 'react-i18next';
import { ActivityIndicator, View } from 'react-native';

import { Button, Text } from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { space } from '@/src/design/tokens';

// =============================================================================
// Loading and error bodies for the privacy screens (P-10, N-07): a quiet
// spinner, or the localized failure with one Retry. Same shape as the
// reminders and settings sub-screens.
// =============================================================================

interface LoadStateViewProps {
  /** null while loading; the localized failure otherwise. */
  errorMessage: string | null;
  onRetry: () => void;
}

export function LoadStateView({ errorMessage, onRetry }: LoadStateViewProps) {
  const { t } = useTranslation();
  const theme = useTheme();

  if (errorMessage === null) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator color={theme.text.secondary} />
      </View>
    );
  }

  return (
    <View
      style={{
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: space[5],
        gap: space[4],
      }}
    >
      <Text variant="callout" tone="secondary" align="center">
        {errorMessage}
      </Text>
      <Button label={t('profile.errors.retry')} variant="secondary" size="md" onPress={onRetry} />
    </View>
  );
}
