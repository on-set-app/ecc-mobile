import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { Chip, FormSheet, Input, SheetSectionLabel, Stack, Text, useToast } from '@/src/design/components';
import { space } from '@/src/design/tokens';
import { apiErrorCopy } from '@/src/lib/api-error-copy';
import { declineTape } from '@/src/lib/tape-client';
import { TAPE_DECLINE_REASON_MAX_LENGTH, type TapeRequestView } from '@/src/shared/dto/tape-request';

// =============================================================================
// DeclineTapeSheet — pilot T-15. A form sheet: Cancel leading, "Decline"
// trailing in the danger tone. The reason is optional (AC): a quick-pick
// chip, a free note, both, or neither. Declining leaves the application
// itself untouched; the server only closes this tape request.
// =============================================================================

const REASON_KEYS = ['notAvailable', 'notRight', 'tooTight', 'other'] as const;
type ReasonKey = (typeof REASON_KEYS)[number];

const REASON_JOINER = ' — ';

interface Props {
  readonly visible: boolean;
  readonly request: TapeRequestView;
  readonly onClose: () => void;
  readonly onDeclined: (updated: TapeRequestView) => void;
}

export function DeclineTapeSheet({ visible, request, onClose, onDeclined }: Props) {
  const { t } = useTranslation();
  const toast = useToast();
  const [reason, setReason] = useState<ReasonKey | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  const reset = () => {
    setReason(null);
    setNote('');
  };

  const submit = async () => {
    if (busy) return;
    const text = [reason ? t(`tapeRequest.decline.reasons.${reason}`) : null, note.trim() || null]
      .filter((part): part is string => Boolean(part))
      .join(REASON_JOINER)
      .slice(0, TAPE_DECLINE_REASON_MAX_LENGTH);
    setBusy(true);
    try {
      const updated = await declineTape(request.id, text ? { reason: text } : {});
      toast.showSuccess(t('tapeRequest.decline.done'));
      reset();
      onDeclined(updated);
    } catch (err) {
      toast.showError(apiErrorCopy(err, t, { fallbackKey: 'tape.errors.declineFailed' }));
    } finally {
      setBusy(false);
    }
  };

  return (
    <FormSheet
      visible={visible}
      title={t('tapeRequest.decline.title')}
      onCancel={() => {
        reset();
        onClose();
      }}
      busy={busy}
      verb={{
        label: t('tape.declineCta'),
        tone: 'danger',
        busy,
        onPress: () => void submit(),
      }}
    >
      <Stack gap={2}>
        <SheetSectionLabel label={t('tapeRequest.decline.reasonHeader')} />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2] }}>
          {REASON_KEYS.map((key) => (
            <Chip
              key={key}
              label={t(`tapeRequest.decline.reasons.${key}`)}
              selected={reason === key}
              accessibilityState={{ selected: reason === key }}
              onPress={() => setReason((current) => (current === key ? null : key))}
            />
          ))}
        </View>
      </Stack>
      <Input
        label={t('tapeRequest.decline.noteLabel')}
        value={note}
        onChangeText={setNote}
        multiline
        maxLength={TAPE_DECLINE_REASON_MAX_LENGTH}
        editable={!busy}
      />
      <Text variant="footnote" tone="secondary" style={{ paddingHorizontal: space[4] }}>
        {t('tapeRequest.decline.footnote')}
      </Text>
    </FormSheet>
  );
}
