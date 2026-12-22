import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { Chip, Input, Stack, Text, useToast } from '@/src/design/components';
import { space } from '@/src/design/tokens';
import { apiErrorCopy } from '@/src/lib/api-error-copy';
import { CONSENT_TICKS_FOR } from '@/src/lib/consent-ticks';
import { submitReport } from '@/src/lib/report-client';
import { ConsentTicks, useConsentTicks } from '@/src/screens/consents/ConsentTicks';
import { FormSheet } from '@/src/screens/booking/FormSheet';
import {
  ReportReasonValues,
  type ReportReason,
  type ReportSubjectType,
} from '@/src/shared/dto/report';

// =============================================================================
// ReportSheet — form sheet for submitting a safety report.
// -----------------------------------------------------------------------------
// Modal grammar: Cancel leading, Send trailing (enabled once a reason is
// picked and the good-faith tick, contract B5, is ticked). Reason chips are
// a picker, so chips are right here; selection is ink. Optional notes
// (anti-leakage runs server-side; the field's helper nudges the user to keep
// contact info off the report). Submit is idempotent on the backend so an
// accidental double tap is safe.
// =============================================================================

export interface ReportSheetProps {
  visible: boolean;
  subjectType: ReportSubjectType;
  subjectId: string;
  /** Optional caption — e.g. "Report James Carter" or "Report this message". */
  subjectLabel?: string;
  onClose: () => void;
}

export function ReportSheet({
  visible,
  subjectType,
  subjectId,
  subjectLabel,
  onClose,
}: ReportSheetProps) {
  const { t } = useTranslation();
  const toast = useToast();
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  // Contract B5: "submitted in good faith"; Send waits for it.
  const goodFaith = useConsentTicks(CONSENT_TICKS_FOR.report);

  const reset = () => {
    setReason(null);
    setNotes('');
    setBusy(false);
    goodFaith.reset();
  };

  const handleClose = () => {
    reset();
    onClose();
  };

  const handleSubmit = async () => {
    if (!reason || busy || !goodFaith.complete) return;
    setBusy(true);
    try {
      await submitReport({
        subjectType,
        subjectId,
        reason,
        notes: notes.trim() || undefined,
        consents: goodFaith.consents(),
      });
      toast.showSuccess(
        t('report.success', {
          defaultValue: 'Report submitted. Our team will review it.',
        }),
      );
      reset();
      onClose();
    } catch (err) {
      toast.showServerError(
        apiErrorCopy(err, t, { fallbackKey: 'report.errors.submitFailed' }),
      );
      setBusy(false);
    }
  };

  return (
    <FormSheet
      visible={visible}
      title={t('report.title', { defaultValue: 'Report a problem' })}
      cancelLabel={t('common.cancel', { defaultValue: 'Cancel' })}
      onCancel={handleClose}
      busy={busy}
      verb={{
        label: t('report.submit', { defaultValue: 'Send' }),
        onPress: () => void handleSubmit(),
        disabled: !reason || !goodFaith.complete,
        // A reason is plainly missing (the chips sit right under the bar);
        // the tick at the end of the sheet may be out of view.
        accessibilityHint: reason && !goodFaith.complete ? t('consents.tickToContinue') : undefined,
      }}
    >
      {subjectLabel ? (
        <Text variant="callout" tone="secondary">
          {subjectLabel}
        </Text>
      ) : null}

      <Stack gap={2}>
        <Text variant="footnote" tone="secondary" accessibilityRole="header">
          {t('report.reasonLabel', { defaultValue: 'What happened?' })}
        </Text>
        <View
          accessibilityRole="radiogroup"
          style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2] }}
        >
          {ReportReasonValues.map((r) => (
            <Chip
              key={r}
              label={t(`report.reasons.${r}`, { defaultValue: r })}
              selected={reason === r}
              size="sm"
              disabled={busy}
              onPress={() => setReason(r)}
            />
          ))}
        </View>
      </Stack>

      <Input
        value={notes}
        onChangeText={setNotes}
        label={t('report.notesLabel', { defaultValue: 'Details (optional)' })}
        placeholder={t('report.notesPlaceholder', {
          defaultValue: 'Anything else our team should know?',
        })}
        helper={t('report.notesHint', {
          defaultValue: 'Keep contact details off the report — admins read this on-platform.',
        })}
        multiline
        numberOfLines={4}
        editable={!busy}
      />

      <ConsentTicks ticks={goodFaith} disabled={busy} />
    </FormSheet>
  );
}
