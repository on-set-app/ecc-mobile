import { forwardRef } from 'react';
import { useTranslation } from 'react-i18next';
import type { TextInputInstance } from 'react-native';

import { Input } from '@/src/design/components';
import { PHONE_DISPLAY_PREFIX, stripPhonePrefix } from '@/src/lib/phone-input';

// Numerals-only placeholder — locale-neutral by design (no i18n key needed).
const PHONE_PLACEHOLDER_DIGITS = '1012345678';
// "+20 " (4) + 11 digits.
const MAX_FIELD_LENGTH = 15;

interface PhoneFieldProps {
  /** Digits typed after the "+20 " prefix. */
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
      value={PHONE_DISPLAY_PREFIX + value}
      onChangeText={(v) => onChange(stripPhonePrefix(v))}
      onBlur={onBlur}
      placeholder={PHONE_DISPLAY_PREFIX + PHONE_PLACEHOLDER_DIGITS}
      keyboardType="phone-pad"
      textContentType="telephoneNumber"
      autoComplete="tel"
      maxLength={MAX_FIELD_LENGTH}
      helper={t('auth.phoneHelper')}
      error={error}
      // A phone number reads left to right in Arabic too, so "+20" stays in
      // front of the digits and the caret can't land before it mid-number.
      style={{ writingDirection: 'ltr' }}
    />
  );
});
