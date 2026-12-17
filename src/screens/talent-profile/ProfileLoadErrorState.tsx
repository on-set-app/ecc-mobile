import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { Button, Stack, Text } from '@/src/design/components';
import { profileLoadErrorView, type ProfileLoadError } from '@/src/lib/profile-load-error';
import { safeBack } from '@/src/lib/safe-back';

// =============================================================================
// Why a talent profile (or its credits) would not open — shared by both
// screens so a code reads the same on each. Copy and the one next step come
// from profileLoadErrorView; `message` is the apiErrorCopy line for a
// `generic` failure. Try again only when trying again can help; Back always.
// =============================================================================

export interface ProfileLoadErrorStateProps {
  kind: ProfileLoadError;
  message: string;
  retryable: boolean;
  onRetry: () => void;
}

export function ProfileLoadErrorState({
  kind,
  message,
  retryable,
  onRetry,
}: ProfileLoadErrorStateProps) {
  const { t } = useTranslation();
  const router = useRouter();
  const view = profileLoadErrorView(kind);
  return (
    <Stack gap={4} style={{ alignItems: 'center' }}>
      {view.titleKey ? (
        <Text variant="headline" align="center" accessibilityRole="header">
          {t(view.titleKey)}
        </Text>
      ) : null}
      <Text variant="callout" tone="secondary" align="center">
        {view.messageKey ? t(view.messageKey) : message}
      </Text>
      {view.cta ? (
        <Button
          label={t(view.cta.labelKey)}
          variant="primary"
          size="md"
          onPress={() => router.push(view.cta!.route as never)}
        />
      ) : null}
      {retryable ? (
        <Button label={t('common.retry')} variant="primary" size="md" onPress={onRetry} />
      ) : null}
      <Button
        label={t('common.back')}
        variant="secondary"
        size="md"
        onPress={() => safeBack(router, '/(tabs)/explore')}
      />
    </Stack>
  );
}
