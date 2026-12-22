import { useTranslation } from 'react-i18next';
import { Pressable } from 'react-native';

import { FormCardInput, Input, Stack, Text } from '@/src/design/components';
import { MIN_TOUCH_TARGET } from '@/src/design/tokens';
import type { FieldNote } from '@/src/lib/referral-signup';
import { REFERRAL_CODE_INPUT_MAX_LENGTH } from '@/src/shared/dto/referral';

import type { ReferralField } from './useReferralField';

// =============================================================================
// Referral code — the one extra field on a talent's sign-up (referral
// contract §1–§4), with who invited them or why the code can't be used as
// the line under it (never a toast), and a quiet Paste text button. Rendered
// only while `field.visible`.
//   ReferralCodeField  a field of its own (Choose your account, the wizard).
//   ReferralCodeRow    a row of Create account's FormCard, Paste at its end.
// =============================================================================

function noteText(note: FieldNote, t: (key: string, params?: Record<string, string>) => string): string {
  return 'text' in note ? note.text : t(note.key, note.params);
}

/** The field's label, and the one line under it: the error, else the helper. */
function useReferralCopy(field: ReferralField): { label: string; helper?: string; error?: string } {
  const { t } = useTranslation();
  const note = field.note;
  const error = note && note.tone === 'error' ? noteText(note, t) : undefined;
  // "By invite" is only true while the server requires a code.
  const helper =
    note && note.tone === 'helper'
      ? noteText(note, t)
      : t(field.required ? 'referral.field.helper' : 'referral.field.helperOptional');
  const label = t(field.required ? 'referral.field.label' : 'referral.field.labelOptional');
  return { label, error, helper: error ? undefined : helper };
}

const PASTE_HEIGHT = 28;
const PASTE_HIT_SLOP = { top: (MIN_TOUCH_TARGET - PASTE_HEIGHT) / 2, bottom: (MIN_TOUCH_TARGET - PASTE_HEIGHT) / 2 };

function PasteButton({ field, disabled, compact }: { field: ReferralField; disabled?: boolean; compact?: boolean }) {
  const { t } = useTranslation();
  return (
    <Pressable
      onPress={() => void field.paste()}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={t('referral.field.pasteA11y')}
      hitSlop={compact ? PASTE_HIT_SLOP : undefined}
      style={{
        alignSelf: compact ? 'center' : 'flex-start',
        minHeight: compact ? PASTE_HEIGHT : MIN_TOUCH_TARGET,
        justifyContent: 'center',
      }}
    >
      {({ pressed }) => (
        <Text
          variant={compact ? 'subhead' : 'label'}
          weight={compact ? '600' : undefined}
          tone={pressed || disabled ? 'secondary' : 'primary'}
        >
          {t('referral.field.paste')}
        </Text>
      )}
    </Pressable>
  );
}

const CODE_INPUT_PROPS = {
  autoCapitalize: 'characters',
  autoCorrect: false,
  autoComplete: 'off',
  spellCheck: false,
  maxLength: REFERRAL_CODE_INPUT_MAX_LENGTH,
} as const;

export function ReferralCodeField({ field, disabled }: { field: ReferralField; disabled?: boolean }) {
  const copy = useReferralCopy(field);
  if (!field.visible) return null;
  return (
    <Stack gap={1}>
      <Input
        {...CODE_INPUT_PROPS}
        label={copy.label}
        value={field.value}
        onChangeText={field.setValue}
        // Codes are Latin letters and digits: LTR inside the Arabic layout too.
        style={{ writingDirection: 'ltr' }}
        readOnly={disabled}
        accessibilityLabel={copy.label}
        helper={copy.helper}
        error={copy.error}
      />
      <PasteButton field={field} disabled={disabled} />
    </Stack>
  );
}

export function ReferralCodeRow({ field, disabled }: { field: ReferralField; disabled?: boolean }) {
  const copy = useReferralCopy(field);
  if (!field.visible) return null;
  return (
    <FormCardInput
      {...CODE_INPUT_PROPS}
      label={copy.label}
      value={field.value}
      onChangeText={field.setValue}
      // Codes are Latin letters and digits: LTR inside the Arabic layout too.
      inputStyle={{ writingDirection: 'ltr' }}
      readOnly={disabled}
      helper={copy.helper}
      error={copy.error}
      trailing={<PasteButton field={field} disabled={disabled} compact />}
    />
  );
}
