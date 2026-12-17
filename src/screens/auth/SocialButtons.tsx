import FontAwesome6 from '@expo/vector-icons/FontAwesome6';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { Button, Stack } from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { isAppleSignInAvailable, isGoogleSignInAvailable } from '@/src/lib/native-sign-in';

// =============================================================================
// Continue with Apple / Continue with Google (2026-12-17). Apple is Apple's
// HIG white button (Button `apple`), shown on iOS where Sign in with Apple is
// available; Google is the grey secondary button, shown when this build has
// its client ids. Either is hidden rather than offered broken.
// =============================================================================

export const SOCIAL_PROVIDERS = { Apple: 'apple', Google: 'google' } as const;
export type SocialProvider = (typeof SOCIAL_PROVIDERS)[keyof typeof SOCIAL_PROVIDERS];

const LOGO_SIZE = 18;

export function useSocialAvailability(): { apple: boolean; google: boolean } {
  const [apple, setApple] = useState(false);
  useEffect(() => {
    let cancelled = false;
    void isAppleSignInAvailable().then((available) => {
      if (!cancelled) setApple(available);
    });
    return () => {
      cancelled = true;
    };
  }, []);
  return { apple, google: isGoogleSignInAvailable() };
}

export function SocialButtons({
  available,
  busy,
  disabled,
  onPress,
}: {
  available: { apple: boolean; google: boolean };
  /** The provider whose sheet or request is running. */
  busy: SocialProvider | null;
  disabled?: boolean;
  onPress: (provider: SocialProvider) => void;
}) {
  const { t } = useTranslation();
  const theme = useTheme();
  if (!available.apple && !available.google) return null;
  return (
    <Stack gap={3}>
      {available.apple ? (
        <Button
          label={t('auth.social.apple')}
          variant="apple"
          size="lg"
          fullWidth
          loading={busy === SOCIAL_PROVIDERS.Apple}
          disabled={disabled || (busy !== null && busy !== SOCIAL_PROVIDERS.Apple)}
          leadingIcon={<FontAwesome6 name="apple" brand size={LOGO_SIZE} color={theme.appleInk} />}
          onPress={() => onPress(SOCIAL_PROVIDERS.Apple)}
        />
      ) : null}
      {available.google ? (
        <Button
          label={t('auth.social.google')}
          variant="secondary"
          size="lg"
          fullWidth
          loading={busy === SOCIAL_PROVIDERS.Google}
          disabled={disabled || (busy !== null && busy !== SOCIAL_PROVIDERS.Google)}
          leadingIcon={
            <FontAwesome6 name="google" brand size={LOGO_SIZE} color={theme.text.primary} />
          }
          onPress={() => onPress(SOCIAL_PROVIDERS.Google)}
        />
      ) : null}
    </Stack>
  );
}
