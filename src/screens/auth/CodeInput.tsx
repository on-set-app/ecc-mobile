import { forwardRef } from 'react';
import { useTranslation } from 'react-i18next';
import type { TextInputInstance, TextInputProps } from 'react-native';

import { Input } from '@/src/design/components';
import { oneTimeCodeFieldValue } from '@/src/lib/one-time-code';
import { ONE_TIME_CODE_LENGTH } from '@/src/shared/dto/auth';

// =============================================================================
// The 6-digit code from an email (B1: reset, verification). The design
// system's Input, set up for one-time codes: the number pad, the keyboard's
// "from Mail" suggestion (iOS `oneTimeCode`, Android `one-time-code`), and a
// field that keeps digits only, so a pasted "123 456" or an Arabic-Indic
// "١٢٣٤٥٦" fits. The digits are sent normalised (src/lib/one-time-code.ts).
// Codes read left to right in both languages.
// =============================================================================

interface Props extends Omit<TextInputProps, 'value' | 'onChangeText'> {
  value: string;
  onChangeText: (next: string) => void;
  error?: string;
  helper?: string;
}

export const CodeInput = forwardRef<TextInputInstance, Props>(function CodeInput(
  { value, onChangeText, error, helper, ...rest },
  ref,
) {
  const { t } = useTranslation();
  return (
    <Input
      ref={ref}
      // E2E (e2e/flows): the field has no placeholder or label of its own to select by.
      testID="auth-code-input"
      {...rest}
      label={t('auth.code.label')}
      value={value}
      onChangeText={(next) => onChangeText(oneTimeCodeFieldValue(next))}
      keyboardType="number-pad"
      textContentType="oneTimeCode"
      autoComplete="one-time-code"
      autoCorrect={false}
      spellCheck={false}
      // Room for separators while pasting; the field keeps six digits.
      maxLength={ONE_TIME_CODE_LENGTH * 3}
      style={{ writingDirection: 'ltr' }}
      helper={helper}
      error={error}
    />
  );
});
