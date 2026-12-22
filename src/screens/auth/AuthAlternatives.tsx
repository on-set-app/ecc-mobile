import { useTranslation } from 'react-i18next';
import { Pressable } from 'react-native';

import { Stack, Text } from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { MIN_TOUCH_TARGET, radius, space } from '@/src/design/tokens';

import { OrDivider } from './OrDivider';
import { SocialButtons, type SocialProvider } from './SocialButtons';

// =============================================================================
// The other ways in, at the foot of Sign in and Create account (2026-12-22):
// a thin "or continue with" divider and Apple and Google as round icon
// buttons (only those this platform and build offer; with none, the divider
// goes too), then one line to the other screen ("Already have an account?
// Sign in"). AuthScreen keeps it near the bottom of the page.
// =============================================================================

interface Props {
  available: { apple: boolean; google: boolean };
  busy: SocialProvider | null;
  /** Another sign-in or sign-up is running. */
  disabled?: boolean;
  onSocial: (provider: SocialProvider) => void;
  /** "Already have an account?" */
  switchPrompt: string;
  /** "Sign in" */
  switchAction: string;
  onSwitch: () => void;
}

export function AuthAlternatives({ available, busy, disabled, onSocial, switchPrompt, switchAction, onSwitch }: Props) {
  const { t } = useTranslation();
  const theme = useTheme();
  const anySocial = available.apple || available.google;
  return (
    <Stack gap={4}>
      {anySocial ? (
        <Stack gap={4}>
          <OrDivider label={t('auth.signIn.orContinue')} />
          <SocialButtons available={available} busy={busy} disabled={disabled} onPress={onSocial} />
        </Stack>
      ) : null}
      {/* One control: the question and the way to the other screen. */}
      <Pressable
        onPress={onSwitch}
        accessibilityRole="button"
        accessibilityLabel={`${switchPrompt} ${switchAction}`}
        style={({ pressed }) => ({
          minHeight: MIN_TOUCH_TARGET,
          justifyContent: 'center',
          alignSelf: 'center',
          paddingHorizontal: space[3],
          borderRadius: radius.sm,
          backgroundColor: pressed ? theme.pressedFill : 'transparent',
        })}
      >
        <Text variant="subhead" tone="secondary" align="center">
          {switchPrompt}{' '}
          <Text variant="subhead" tone="accent" weight="700">
            {switchAction}
          </Text>
        </Text>
      </Pressable>
    </Stack>
  );
}
