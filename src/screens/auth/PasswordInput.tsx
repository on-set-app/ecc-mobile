import { forwardRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, type TextInputInstance, type TextInputProps } from 'react-native';

import { Input, Text } from '@/src/design/components';
import { MIN_TOUCH_TARGET, space } from '@/src/design/tokens';
import { PASSWORD_INPUT_MAX_LENGTH } from '@/src/lib/password-auth';

// =============================================================================
// A password field: the design system's Input with a Show / Hide text button
// at its end (2026-12-17). Hidden by default; the button names what it does
// next, and its VoiceOver label says it is the password that shows.
// =============================================================================

interface Props extends Omit<TextInputProps, 'secureTextEntry'> {
  label: string;
  helper?: string;
  error?: string;
  /** `newPassword` on sign-up and reset (strong-password suggestions), else `password`. */
  purpose: 'new' | 'current';
}

export const PasswordInput = forwardRef<TextInputInstance, Props>(function PasswordInput(
  { label, helper, error, purpose, ...rest },
  ref,
) {
  const { t } = useTranslation();
  const [visible, setVisible] = useState(false);
  return (
    <Input
      ref={ref}
      {...rest}
      label={label}
      helper={helper}
      error={error}
      secureTextEntry={!visible}
      maxLength={PASSWORD_INPUT_MAX_LENGTH}
      autoCapitalize="none"
      autoCorrect={false}
      spellCheck={false}
      textContentType={purpose === 'new' ? 'newPassword' : 'password'}
      autoComplete={purpose === 'new' ? 'new-password' : 'current-password'}
      // Passwords are typed left to right, inside the Arabic layout too.
      style={{ writingDirection: 'ltr' }}
      accessibilityLabel={label}
      trailing={
        <Pressable
          onPress={() => setVisible((value) => !value)}
          accessibilityRole="button"
          accessibilityLabel={visible ? t('auth.form.hideA11y') : t('auth.form.showA11y')}
          hitSlop={{ top: space[1], bottom: space[1] }}
          style={{
            minHeight: MIN_TOUCH_TARGET,
            minWidth: MIN_TOUCH_TARGET,
            justifyContent: 'center',
            alignItems: 'flex-end',
            paddingStart: space[2],
          }}
        >
          {({ pressed }) => (
            <Text variant="label" tone={pressed ? 'secondary' : 'primary'}>
              {visible ? t('auth.form.hide') : t('auth.form.show')}
            </Text>
          )}
        </Pressable>
      }
    />
  );
});
