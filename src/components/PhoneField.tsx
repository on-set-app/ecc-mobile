import { useTranslation } from 'react-i18next';

import { Input } from '@/src/design/components';
import { PHONE_DISPLAY_PREFIX, phoneInputToE164, stripPhonePrefix } from '@/src/lib/phone-input';

// Numerals-only placeholder — locale-neutral by design (no i18n key needed).
const PHONE_PLACEHOLDER_DIGITS = '1012345678';
// "+20 " (4) + 11 digits.
const MAX_FIELD_LENGTH = 15;
/** Don't call a number wrong while the user is still typing its first digits. */
const SHOW_INVALID_AFTER = 3;

interface PhoneFieldProps {
  /** Digits typed after the "+20 " prefix. */
  value: string;
  onChange: (digits: string) => void;
  /** Server-side refusal (e.g. the number is on another account). */
  error?: string;
}

/**
 * Onboarding phone field (2026-11-02). Contact detail only: it is NOT
 * verified, and the helper says who sees it and when.
 */
export function PhoneField({ value, onChange, error }: PhoneFieldProps) {
  const { t } = useTranslation();
  const invalid = value.length > SHOW_INVALID_AFTER && phoneInputToE164(value) === null;
  return (
    <Input
      label={t('auth.phoneLabel')}
      value={PHONE_DISPLAY_PREFIX + value}
      onChangeText={(v) => onChange(stripPhonePrefix(v))}
      placeholder={PHONE_DISPLAY_PREFIX + PHONE_PLACEHOLDER_DIGITS}
      keyboardType="phone-pad"
      textContentType="telephoneNumber"
      autoComplete="tel"
      maxLength={MAX_FIELD_LENGTH}
      helper={t('auth.phoneHelper')}
      error={error ?? (invalid ? t('validation.phone.invalidFormat') : undefined)}
    />
  );
}
