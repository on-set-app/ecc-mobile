import { forwardRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, type TextInputInstance, type TextInputProps } from 'react-native';

import { FormCardInput, Text } from '@/src/design/components';
import { MIN_TOUCH_TARGET, space } from '@/src/design/tokens';
import { PASSWORD_INPUT_MAX_LENGTH } from '@/src/lib/password-auth';

// =============================================================================
// A password row in a FormCard, with a Show / Hide text button at its end
// (2026-12-17; in the card since 2026-12-22). Hidden by default; the button
// names what it does next, and its VoiceOver label says it is the password
// that shows.
// =============================================================================

interface Props extends Omit<TextInputProps, 'secureTextEntry' | 'style'> {
  label: string;
  helper?: string;
  error?: string;
  /** `newPassword` on sign-up and reset (strong-password suggestions), else `password`. */
  purpose: 'new' | 'current';
}

const SHOW_HIDE_HEIGHT = 28;
const SHOW_HIDE_HIT_SLOP = { top: (MIN_TOUCH_TARGET - SHOW_HIDE_HEIGHT) / 2, bottom: (MIN_TOUCH_TARGET - SHOW_HIDE_HEIGHT) / 2 };

export const PasswordInput = forwardRef<TextInputInstance, Props>(function PasswordInput(
  { label, helper, error, purpose, ...rest },
  ref,
) {
  const { t } = useTranslation();
  const [visible, setVisible] = useState(false);
  return (
    <FormCardInput
      ref={ref}
      {...rest}
      label={label}
      helper={helper}
      error={error}
      // A visible value line, so Show / Hide reads as part of it.
      placeholder={rest.placeholder ?? t('auth.form.passwordPh')}
      secureTextEntry={!visible}
      maxLength={PASSWORD_INPUT_MAX_LENGTH}
      autoCapitalize="none"
      autoCorrect={false}
      spellCheck={false}
      textContentType={purpose === 'new' ? 'newPassword' : 'password'}
      autoComplete={purpose === 'new' ? 'new-password' : 'current-password'}
      // Passwords are typed left to right, inside the Arabic layout too.
      inputStyle={{ writingDirection: 'ltr' }}
      trailing={
        <Pressable
          onPress={() => setVisible((value) => !value)}
          accessibilityRole="button"
          accessibilityLabel={visible ? t('auth.form.hideA11y') : t('auth.form.showA11y')}
          // Drawn one line tall so the row stays compact; the hit area
          // reaches past the row's padding to 48 pt.
          hitSlop={SHOW_HIDE_HIT_SLOP}
          style={{
            minHeight: SHOW_HIDE_HEIGHT,
            minWidth: MIN_TOUCH_TARGET,
            justifyContent: 'center',
            alignItems: 'flex-end',
            paddingStart: space[2],
          }}
        >
          {({ pressed }) => (
            <Text variant="subhead" weight="600" tone={pressed ? 'secondary' : 'primary'}>
              {visible ? t('auth.form.hide') : t('auth.form.show')}
            </Text>
          )}
        </Pressable>
      }
    />
  );
});
