import { useTranslation } from 'react-i18next';
import { Pressable } from 'react-native';

import { Input, Stack, Text } from '@/src/design/components';
import { MIN_TOUCH_TARGET } from '@/src/design/tokens';
import type { FieldNote } from '@/src/lib/referral-signup';
import { REFERRAL_CODE_INPUT_MAX_LENGTH } from '@/src/shared/dto/referral';

import type { ReferralField } from './useReferralField';

// =============================================================================
// Referral code — the one extra field on a talent's sign-up form (referral
// contract §1–§4). The design system's Input, with who invited them or why
// the code can't be used as the line under it (never a toast), and a quiet
// Paste text button. Rendered only while `field.visible`.
// =============================================================================

function noteText(note: FieldNote, t: (key: string, params?: Record<string, string>) => string): string {
  return 'text' in note ? note.text : t(note.key, note.params);
}

export function ReferralCodeField({ field, disabled }: { field: ReferralField; disabled?: boolean }) {
  const { t } = useTranslation();
  if (!field.visible) return null;

  const note = field.note;
  const error = note && note.tone === 'error' ? noteText(note, t) : undefined;
  // "By invite" is only true while the server requires a code.
  const helper =
    note && note.tone === 'helper'
      ? noteText(note, t)
      : t(field.required ? 'referral.field.helper' : 'referral.field.helperOptional');
  const label = t(field.required ? 'referral.field.label' : 'referral.field.labelOptional');

  return (
    <Stack gap={1}>
      <Input
        label={label}
        value={field.value}
        onChangeText={field.setValue}
        autoCapitalize="characters"
        autoCorrect={false}
        autoComplete="off"
        spellCheck={false}
        maxLength={REFERRAL_CODE_INPUT_MAX_LENGTH}
        // Codes are Latin letters and digits: LTR inside the Arabic layout too.
        style={{ writingDirection: 'ltr' }}
        readOnly={disabled}
        accessibilityLabel={label}
        helper={error ? undefined : helper}
        error={error}
      />
      <Pressable
        onPress={() => void field.paste()}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityLabel={t('referral.field.pasteA11y')}
        style={{ alignSelf: 'flex-start', minHeight: MIN_TOUCH_TARGET, justifyContent: 'center' }}
      >
        {({ pressed }) => (
          <Text variant="label" tone={pressed || disabled ? 'secondary' : 'primary'}>
            {t('referral.field.paste')}
          </Text>
        )}
      </Pressable>
    </Stack>
  );
}
