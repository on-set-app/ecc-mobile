import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { Button, Stack, Surface, Text, TextureBackdrop } from '@/src/design/components';
import { successBackdrop } from '@/src/design/success-moment';
import { useTheme } from '@/src/design/theme';
import { withAuthRoute } from '@/src/lib/route-guard';
import { safeBack } from '@/src/lib/safe-back';
import { signOutToWelcome } from '@/src/lib/sign-out';
import { SettingsPage } from '@/src/screens/settings/SettingsPage';

// =============================================================================
// /sign-out — Sign out asks first (Settings → Sign out), in the design's
// auth glass style: the moving ivory texture behind the page (the amber one
// at 0.45 in dark; their stills under Reduce Motion), one glass card with
// the question and what happens. Sign out (the red action) ends the session
// through the same flow as everywhere else (signOutToWelcome: undo-window
// deletes are flushed, the stack is reset to the signed-out entry). Cancel
// goes back to Settings.
// =============================================================================

function SignOutScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  const router = useRouter();
  const backdrop = successBackdrop(theme.scheme);
  const [busy, setBusy] = useState(false);
  const onCancel = () => safeBack(router, '/settings');

  const onSignOut = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await signOutToWelcome(router);
    } finally {
      setBusy(false);
    }
  };

  return (
    <SettingsPage
      title={t('settings.signOut')}
      onBack={onCancel}
      backdrop={<TextureBackdrop texture={backdrop.texture} opacity={backdrop.opacity} />}
    >
      {/* A lone card on the page: it may own glass. */}
      <Surface glass padding={4}>
        <Stack gap={2}>
          <Text variant="title1" accessibilityRole="header">
            {t('signOutPage.question')}
          </Text>
          <Text variant="callout" tone="secondary">
            {t('signOutPage.body')}
          </Text>
        </Stack>
      </Surface>
      <Stack gap={3}>
        <Button
          label={t('settings.signOut')}
          variant="destructive"
          size="lg"
          fullWidth
          loading={busy}
          onPress={() => void onSignOut()}
        />
        <Button label={t('common.cancel')} variant="secondary" size="lg" fullWidth disabled={busy} onPress={onCancel} />
      </Stack>
    </SettingsPage>
  );
}

export default withAuthRoute(SignOutScreen);
