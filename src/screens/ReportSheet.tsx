import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';

import {
  Button,
  Chip,
  Input,
  Stack,
  Surface,
  Text,
  useToast,
} from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { color, space } from '@/src/design/tokens';
import { ApiError } from '@/src/lib/api';
import { submitReport } from '@/src/lib/report-client';
import {
  ReportReasonValues,
  type ReportReason,
  type ReportSubjectType,
} from '@/src/shared/dto/report';

// =============================================================================
// ReportSheet — bottom-sheet modal for submitting a safety report.
// -----------------------------------------------------------------------------
// Reason chip group + optional notes (anti-leakage runs server-side; the
// hint here just nudges the user to keep contact info off-platform).
// Submit is idempotent on the backend so accidental double-tap is safe.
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
  const theme = useTheme();
  const toast = useToast();
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);

  const reset = () => {
    setReason(null);
    setNotes('');
    setBusy(false);
  };

  const handleClose = () => {
    reset();
    onClose();
  };

  const handleSubmit = async () => {
    if (!reason || busy) return;
    setBusy(true);
    try {
      await submitReport({
        subjectType,
        subjectId,
        reason,
        notes: notes.trim() || undefined,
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
        err instanceof ApiError
          ? err.message
          : t('report.errors.submitFailed', {
              defaultValue: 'Could not submit report.',
            }),
      );
      setBusy(false);
    }
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent
      onRequestClose={handleClose}
    >
      <View style={{ flex: 1, justifyContent: 'flex-end' }}>
        {/* Scrim — tapping outside the sheet dismisses (locked while submitting). */}
        <Pressable
          style={[StyleSheet.absoluteFill, { backgroundColor: color.scrim.strong }]}
          onPress={handleClose}
          disabled={busy}
          accessibilityRole="button"
          accessibilityLabel={t('report.closeA11y', {
            defaultValue: 'Close report sheet',
          })}
        />
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <Surface
            padding={5}
            radiusKey="lg"
            variant="outlined"
            bordered={false}
            style={{
              borderBottomLeftRadius: 0,
              borderBottomRightRadius: 0,
              paddingBottom: Platform.OS === 'ios' ? space[8] : space[5],
            }}
          >
            {/* Grabber */}
            <View style={{ alignItems: 'center', paddingBottom: space[2] }}>
              <View
                style={{
                  width: 36,
                  height: 4,
                  borderRadius: 2,
                  backgroundColor: theme.border,
                }}
              />
            </View>
            <ScrollView keyboardShouldPersistTaps="handled" style={{ maxHeight: 600 }}>
              <Stack gap={4}>
                <Stack gap={1}>
                  <Text variant="h2" tone="primary">
                    {t('report.title', { defaultValue: 'Report a problem' })}
                  </Text>
                  {subjectLabel ? (
                    <Text variant="body" tone="secondary">
                      {subjectLabel}
                    </Text>
                  ) : null}
                </Stack>

                <Stack gap={2}>
                  <Text variant="caption" tone="tertiary" weight="600">
                    {t('report.reasonLabel', { defaultValue: 'WHAT HAPPENED?' }).toUpperCase()}
                  </Text>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2] }}>
                    {ReportReasonValues.map((r) => (
                      <Chip
                        key={r}
                        label={t(`report.reasons.${r}`, { defaultValue: r })}
                        selected={reason === r}
                        size="sm"
                        onPress={() => setReason(r)}
                      />
                    ))}
                  </View>
                </Stack>

                <Stack gap={2}>
                  <Text variant="caption" tone="tertiary" weight="600">
                    {t('report.notesLabel', { defaultValue: 'DETAILS (OPTIONAL)' }).toUpperCase()}
                  </Text>
                  <Input
                    value={notes}
                    onChangeText={setNotes}
                    placeholder={t('report.notesPlaceholder', {
                      defaultValue: 'Anything else our team should know?',
                    })}
                    multiline
                    numberOfLines={4}
                  />
                  <Text variant="caption" tone="tertiary">
                    {t('report.notesHint', {
                      defaultValue:
                        'Keep contact details off the report — admins read this on-platform.',
                    })}
                  </Text>
                </Stack>

                <Stack direction="row" gap={2}>
                  <View style={{ flex: 1 }}>
                    <Button
                      label={t('common.cancel', { defaultValue: 'Cancel' })}
                      variant="ghost"
                      size="md"
                      fullWidth
                      disabled={busy}
                      onPress={handleClose}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Button
                      label={t('report.submit', { defaultValue: 'Submit' })}
                      variant="primary"
                      size="md"
                      fullWidth
                      loading={busy}
                      disabled={!reason || busy}
                      onPress={handleSubmit}
                    />
                  </View>
                </Stack>
              </Stack>
            </ScrollView>
          </Surface>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
}
