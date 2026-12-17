import * as AppleAuthentication from 'expo-apple-authentication';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { Button, Stack } from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { radius, size as controlSize } from '@/src/design/tokens';
import { isAppleSignInAvailable, isGoogleSignInAvailable } from '@/src/lib/native-sign-in';

import { GoogleMark } from './GoogleMark';

// =============================================================================
// Continue with Apple / Continue with Google (2026-12-17).
//   * Apple: Apple's own AppleAuthenticationButton ("Continue with Apple",
//     white with a black outline on the light canvas, plain white on the
//     dark one), shown on iOS where Sign in with Apple is available. Its
//     title is drawn by iOS in the system language, not from our copy (owner
//     decision: lowest App Review risk). Radius and height match our large
//     buttons.
//   * Google: the neutral (grey) button with Google's four-colour "G"
//     (GoogleMark), shown when this build has its client ids.
// Either is hidden rather than offered broken.
// =============================================================================

export const SOCIAL_PROVIDERS = { Apple: 'apple', Google: 'google' } as const;
export type SocialProvider = (typeof SOCIAL_PROVIDERS)[keyof typeof SOCIAL_PROVIDERS];

const LOGO_SIZE = 18;
/** The native Apple button while another sign-in runs (it has no disabled look of its own). */
const BLOCKED_OPACITY = 0.4;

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
  const blocked = Boolean(disabled) || busy !== null;
  return (
    <Stack gap={3}>
      {available.apple && busy === SOCIAL_PROVIDERS.Apple ? (
        // The native button has no busy look and takes no accessibility
        // state. While Apple's sheet and then our server call run, a
        // design-system button in its loading state stands in, the same
        // size, announced as busy.
        <Button
          label={t('auth.social.appleBusy')}
          accessibilityLabel={t('auth.social.appleBusy')}
          variant="secondary"
          size="lg"
          fullWidth
          loading
        />
      ) : available.apple ? (
        // While Google runs: dimmed, no presses, and hidden from assistive
        // tech (it would announce as available).
        <View
          pointerEvents={blocked ? 'none' : 'auto'}
          style={{ opacity: blocked ? BLOCKED_OPACITY : 1 }}
          accessibilityElementsHidden={blocked}
          importantForAccessibility={blocked ? 'no-hide-descendants' : 'auto'}
        >
          <AppleAuthentication.AppleAuthenticationButton
            buttonType={AppleAuthentication.AppleAuthenticationButtonType.CONTINUE}
            buttonStyle={
              theme.scheme === 'dark'
                ? AppleAuthentication.AppleAuthenticationButtonStyle.WHITE
                : AppleAuthentication.AppleAuthenticationButtonStyle.WHITE_OUTLINE
            }
            cornerRadius={radius.button}
            style={{ height: controlSize.controlLg, alignSelf: 'stretch' }}
            onPress={() => onPress(SOCIAL_PROVIDERS.Apple)}
          />
        </View>
      ) : null}
      {available.google ? (
        <Button
          label={t('auth.social.google')}
          variant="secondary"
          size="lg"
          fullWidth
          loading={busy === SOCIAL_PROVIDERS.Google}
          disabled={disabled || (busy !== null && busy !== SOCIAL_PROVIDERS.Google)}
          leadingIcon={<GoogleMark size={LOGO_SIZE} />}
          onPress={() => onPress(SOCIAL_PROVIDERS.Google)}
        />
      ) : null}
    </Stack>
  );
}
