import { forwardRef } from 'react';
import { useTranslation } from 'react-i18next';
import type { TextInputInstance } from 'react-native';

import { Input } from '@/src/design/components';
import { NUMBER_KEYBOARD } from '@/src/design/number-keyboard';
import { PHONE_COUNTRY_CODE, phoneDigitsFromInput } from '@/src/lib/phone-input';

// Numerals-only placeholder — locale-neutral by design (no i18n key needed).
const PHONE_PLACEHOLDER_DIGITS = '1012345678';
// Room for a pasted or autofilled "+20 10 1234 5678"; the value keeps 11 digits.
const MAX_FIELD_LENGTH = 20;

interface PhoneFieldProps {
  /** The digits typed after "+20" (at most 11). */
  value: string;
  onChange: (digits: string) => void;
  /** Checked by the form when the field is left (round 4, F), or a server refusal. */
  error?: string;
  onBlur?: () => void;
}

/**
 * Onboarding phone field (2026-11-02). Contact detail only: it is NOT
 * verified, and the helper says who sees it and when. It no longer judges
 * the number while it is typed: the form checks it on blur and on Submit.
 *
 * "+20" is a fixed box inside the outline, and the field holds the digits
 * only. Box and number read left to right in Arabic too, "+20" on the left.
 */
export const PhoneField = forwardRef<TextInputInstance, PhoneFieldProps>(function PhoneField(
  { value, onChange, error, onBlur },
  ref,
) {
  const { t } = useTranslation();
  return (
    <Input
      ref={ref}
      label={t('auth.phoneLabel')}
      prefix={PHONE_COUNTRY_CODE}
      ltr
      value={value}
      onChangeText={(v) => onChange(phoneDigitsFromInput(v))}
      onBlur={onBlur}
      placeholder={PHONE_PLACEHOLDER_DIGITS}
      keyboardType={NUMBER_KEYBOARD}
      textContentType="telephoneNumber"
      autoComplete="tel"
      maxLength={MAX_FIELD_LENGTH}
      helper={t('auth.phoneHelper')}
      error={error}
    />
  );
});
