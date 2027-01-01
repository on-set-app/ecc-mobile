import { forwardRef } from 'react';
import { useTranslation } from 'react-i18next';
import type { TextInputInstance, TextInputProps } from 'react-native';

import { FormCardInput } from '@/src/design/components';
import { oneTimeCodeFieldValue } from '@/src/lib/one-time-code';
import { ONE_TIME_CODE_LENGTH } from '@/src/shared/dto/auth';
import { NUMBER_KEYBOARD } from '@/src/design/number-keyboard';

// =============================================================================
// The 6-digit code from an email (B1: reset, verification). A FormCard row,
// set up for one-time codes: the number pad, the keyboard's
// "from Mail" suggestion (iOS `oneTimeCode`, Android `one-time-code`), and a
// field that keeps digits only, so a pasted "123 456" or an Arabic-Indic
// "١٢٣٤٥٦" fits. The digits are sent normalised (src/lib/one-time-code.ts).
// Codes read left to right in both languages.
// =============================================================================

interface Props extends Omit<TextInputProps, 'value' | 'onChangeText' | 'style' | 'testID'> {
  value: string;
  onChangeText: (next: string) => void;
  error?: string;
  helper?: string;
  /** The e2e id; the sign-in and setup screens keep auth-code-input. */
  testID?: string;
}

export const CodeInput = forwardRef<TextInputInstance, Props>(function CodeInput(
  { value, onChangeText, error, helper, testID = 'auth-code-input', ...rest },
  ref,
) {
  const { t } = useTranslation();
  return (
    <FormCardInput
      ref={ref}
      {...rest}
      // The backend's end-to-end tests find the field by this id.
      testID={testID}
      label={t('auth.code.label')}
      value={value}
      onChangeText={(next) => onChangeText(oneTimeCodeFieldValue(next))}
      keyboardType={NUMBER_KEYBOARD}
      textContentType="oneTimeCode"
      autoComplete="one-time-code"
      autoCorrect={false}
      spellCheck={false}
      // Room for separators while pasting; the field keeps six digits.
      maxLength={ONE_TIME_CODE_LENGTH * 3}
      inputStyle={{ writingDirection: 'ltr' }}
      helper={helper}
      error={error}
    />
  );
});
