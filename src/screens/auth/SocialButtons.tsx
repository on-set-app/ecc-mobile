import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { RoundButton } from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { space } from '@/src/design/tokens';
import { isAppleSignInAvailable, isGoogleSignInAvailable } from '@/src/lib/native-sign-in';

import { GoogleMark } from './GoogleMark';

// =============================================================================
// Apple and Google as two small round icon buttons (2026-12-22), side by side
// under "or continue with": the round glass button of the design system
// (RoundButton) with Apple's logo in ink and Google's four-colour "G".
//   * Apple shows on iOS where Sign in with Apple is available; Google when
//     this build has its client ids. Either is hidden rather than offered
//     broken.
//   * Each is named for VoiceOver ("Continue with Apple"). While one runs, it
//     shows a spinner, is announced as busy ("Continuing with Apple…") and
//     both take no presses.
// =============================================================================

export const SOCIAL_PROVIDERS = { Apple: 'apple', Google: 'google' } as const;
export type SocialProvider = (typeof SOCIAL_PROVIDERS)[keyof typeof SOCIAL_PROVIDERS];

const LOGO_SIZE = 20;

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

/** Apple's logo, one ink: the scheme's primary ink, as Apple's guidelines ask (black or white). */
function AppleMark({ size, color }: { size: number; color: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path
        fill={color}
        d="M12.152 6.896c-.948 0-2.415-1.078-3.96-1.04-2.04.027-3.91 1.183-4.961 3.014-2.117 3.675-.546 9.103 1.519 12.09 1.013 1.454 2.208 3.09 3.792 3.039 1.52-.065 2.09-.987 3.935-.987 1.831 0 2.35.987 3.96.948 1.637-.026 2.676-1.48 3.676-2.948 1.156-1.688 1.636-3.325 1.662-3.415-.039-.013-3.182-1.221-3.22-4.857-.026-3.04 2.48-4.494 2.597-4.559-1.429-2.09-3.623-2.324-4.39-2.376-2-.156-3.675 1.09-4.61 1.09zM15.53 3.83c.843-1.012 1.4-2.427 1.245-3.83-1.207.052-2.662.805-3.532 1.818-.78.896-1.454 2.338-1.273 3.714 1.338.104 2.715-.688 3.559-1.701"
      />
    </Svg>
  );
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
  const spinner = <ActivityIndicator color={theme.text.primary} />;
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'center', gap: space[4] }}>
      {available.apple ? (
        <RoundButton
          accessibilityLabel={busy === SOCIAL_PROVIDERS.Apple ? t('auth.social.appleBusy') : t('auth.social.apple')}
          accessibilityState={{ busy: busy === SOCIAL_PROVIDERS.Apple }}
          disabled={blocked}
          onPress={() => onPress(SOCIAL_PROVIDERS.Apple)}
        >
          {busy === SOCIAL_PROVIDERS.Apple ? spinner : <AppleMark size={LOGO_SIZE} color={theme.text.primary} />}
        </RoundButton>
      ) : null}
      {available.google ? (
        <RoundButton
          accessibilityLabel={busy === SOCIAL_PROVIDERS.Google ? t('auth.social.googleBusy') : t('auth.social.google')}
          accessibilityState={{ busy: busy === SOCIAL_PROVIDERS.Google }}
          disabled={blocked}
          onPress={() => onPress(SOCIAL_PROVIDERS.Google)}
        >
          {busy === SOCIAL_PROVIDERS.Google ? spinner : <GoogleMark size={LOGO_SIZE} />}
        </RoundButton>
      ) : null}
    </View>
  );
}
