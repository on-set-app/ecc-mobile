import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button, FormMessage, Stack, Text } from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { space } from '@/src/design/tokens';

// =============================================================================
// A reset link opened while signed in (app/auth/_layout.tsx): "You're signed
// in as …. Sign out to set a new password?" Sign out (the app's normal
// sign-out, then the reset screen with the link's token; a failure is said
// above the buttons) or Cancel (back where the user was, else the app).
// The address shows when the session has one; otherwise the line without it.
// =============================================================================

export function ResetSignOutPrompt(props: {
  email: string | null;
  onSignOut: () => Promise<void>;
  onCancel: () => void;
}) {
  const { t } = useTranslation();
  const theme = useTheme();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const inFlight = useRef(false);

  const signOut = async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setFailed(false);
    try {
      await props.onSignOut();
    } catch {
      setFailed(true);
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <SafeAreaView style={{ flex: 1, justifyContent: 'center', paddingHorizontal: space[4] }}>
        <Stack gap={6}>
          <Stack gap={2}>
            <Text variant="title2" accessibilityRole="header">
              {t('auth.resetSignedIn.title')}
            </Text>
            <Text variant="body" tone="secondary">
              {props.email
                ? t('auth.resetSignedIn.bodyEmail', { email: props.email })
                : t('auth.resetSignedIn.body')}
            </Text>
          </Stack>
          <Stack gap={3}>
            <FormMessage message={failed ? t('auth.resetSignedIn.signOutFailed') : null} />
            <Button
              label={t('auth.resetSignedIn.signOut')}
              variant="primary"
              size="lg"
              fullWidth
              loading={busy}
              onPress={() => void signOut()}
            />
            <Button
              label={t('common.cancel')}
              variant="secondary"
              size="lg"
              fullWidth
              disabled={busy}
              onPress={props.onCancel}
            />
          </Stack>
        </Stack>
      </SafeAreaView>
    </View>
  );
}
