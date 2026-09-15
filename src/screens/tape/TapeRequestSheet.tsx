import { useEffect, useState } from 'react';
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
import Svg, { Path } from 'react-native-svg';

import { Button, Chip, Input, Stack, Text, useToast } from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { color, radius, space } from '@/src/design/tokens';
import { ApiError } from '@/src/lib/api';
import { createTapeRequest, TAPE_ERROR_CODES } from '@/src/lib/tape-client';
import {
  dueAtForPresetDays,
  TAPE_DUE_PRESETS,
  type TapeDuePresetKey,
} from '@/src/lib/tape-dates';
import type { TapeRequestView } from '@/src/shared/dto/tape-request';
import {
  TAPE_INSTRUCTIONS_MAX_LENGTH,
  TAPE_SIDES_MAX_LENGTH,
} from '@/src/shared/dto/tape-request';
import { isolate } from '@/src/lib/bidi';

// =============================================================================
// TapeRequestSheet — producer asks an applicant for a self-tape.
// -----------------------------------------------------------------------------
// Same bottom-sheet chrome as TalentSearchFilterSheet / InviteToApplySheet:
// scrim tap-to-close, grabber, ✕ / centered title header, scrollable body,
// sticky full-width CTA footer.
//
// Body: required instructions (the brief), optional sides (scene text) and
// a due-date choice as preset chips (None / 3 days / 7 days — materialized
// client-side to an ISO datetime; no date-picker dependency).
// =============================================================================

const DEFAULT_DUE_PRESET: TapeDuePresetKey = 'dueNone';

interface Props {
  visible: boolean;
  /** Application the tape is requested on (route param of the detail screen). */
  applicationId: string;
  /** Shown in the subtitle so the producer knows who they're asking. */
  talentName: string;
  onClose: () => void;
  /** A new open request was created — prepend it to the host's list. */
  onCreated: (created: TapeRequestView) => void;
  /** 409 TAPE_REQUEST_EXISTS — an open request already exists; refetch. */
  onAlreadyExists: () => void;
}

export function TapeRequestSheet({
  visible,
  applicationId,
  talentName,
  onClose,
  onCreated,
  onAlreadyExists,
}: Props) {
  const { t } = useTranslation();
  const theme = useTheme();
  const toast = useToast();

  const [instructions, setInstructions] = useState('');
  const [sides, setSides] = useState('');
  const [duePreset, setDuePreset] = useState<TapeDuePresetKey>(DEFAULT_DUE_PRESET);
  const [busy, setBusy] = useState(false);

  // Re-seed on every open — the Modal stays mounted across open/close so a
  // previous draft would otherwise leak into the next request.
  useEffect(() => {
    if (!visible) return;
    setInstructions('');
    setSides('');
    setDuePreset(DEFAULT_DUE_PRESET);
    setBusy(false);
  }, [visible]);

  const canSubmit = instructions.trim().length > 0 && !busy;

  const handleSubmit = async () => {
    if (!canSubmit) return;
    setBusy(true);
    const preset = TAPE_DUE_PRESETS.find((p) => p.key === duePreset);
    const dueAt = dueAtForPresetDays(preset?.days ?? null);
    const trimmedSides = sides.trim();
    try {
      const created = await createTapeRequest(applicationId, {
        instructions: instructions.trim(),
        ...(trimmedSides ? { sides: trimmedSides } : {}),
        ...(dueAt !== undefined ? { dueAt } : {}),
      });
      toast.showSuccess(t('tape.sendSuccess', { name: isolate(talentName) }));
      onCreated(created);
      onClose();
    } catch (err) {
      if (err instanceof ApiError && err.code === TAPE_ERROR_CODES.Exists) {
        toast.showWarning(t('tape.alreadyRequested'));
        onAlreadyExists();
        onClose();
      } else {
        toast.showServerError(
          err instanceof ApiError ? err.message : t('tape.errors.createFailed'),
        );
        setBusy(false);
      }
    }
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <View style={{ flex: 1, justifyContent: 'flex-end' }}>
        {/* Scrim — tapping outside the sheet dismisses. */}
        <Pressable
          style={[StyleSheet.absoluteFill, { backgroundColor: color.scrim.strong }]}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel={t('tape.closeA11y')}
        />
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
          <View
            style={{
              backgroundColor: theme.surface,
              borderTopLeftRadius: radius.lg,
              borderTopRightRadius: radius.lg,
              maxHeight: '88%',
              paddingBottom: Platform.OS === 'ios' ? space[8] : space[5],
            }}
          >
            {/* Grabber */}
            <View style={{ alignItems: 'center', paddingTop: space[2] }}>
              <View
                style={{
                  width: 36,
                  height: 4,
                  borderRadius: 2,
                  backgroundColor: theme.border,
                }}
              />
            </View>

            {/* Header: ✕ / centered title / spacer */}
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                paddingHorizontal: space[5],
                paddingTop: space[3],
                paddingBottom: space[3],
              }}
            >
              <Pressable
                onPress={onClose}
                hitSlop={10}
                accessibilityRole="button"
                accessibilityLabel={t('tape.closeA11y')}
                style={{ width: 56, alignItems: 'flex-start' }}
              >
                <Svg width={18} height={18} viewBox="0 0 24 24" fill="none">
                  <Path
                    d="M6 6 L18 18 M18 6 L6 18"
                    stroke={theme.text.secondary}
                    strokeWidth={2}
                    strokeLinecap="round"
                  />
                </Svg>
              </Pressable>
              <Text variant="h3" tone="primary" weight="600" align="center" style={{ flex: 1 }}>
                {t('tape.sheetTitle')}
              </Text>
              <View style={{ width: 56 }} />
            </View>

            <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: theme.border }} />

            <ScrollView
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={{
                paddingHorizontal: space[5],
                paddingTop: space[4],
                paddingBottom: space[4],
              }}
            >
              <Stack gap={5}>
                <Text variant="body" tone="secondary">
                  {t('tape.sheetSubtitle', { name: isolate(talentName) })}
                </Text>

                <Stack gap={2}>
                  <Text
                    variant="caption"
                    tone="tertiary"
                    weight="600"
                    style={{ letterSpacing: 0.6 }}
                  >
                    {t('tape.instructions').toUpperCase()}
                  </Text>
                  <Input
                    value={instructions}
                    onChangeText={setInstructions}
                    placeholder={t('tape.instructionsPlaceholder')}
                    multiline
                    numberOfLines={4}
                    maxLength={TAPE_INSTRUCTIONS_MAX_LENGTH}
                  />
                </Stack>

                <Stack gap={2}>
                  <Text
                    variant="caption"
                    tone="tertiary"
                    weight="600"
                    style={{ letterSpacing: 0.6 }}
                  >
                    {t('tape.sidesOptional').toUpperCase()}
                  </Text>
                  <Input
                    value={sides}
                    onChangeText={setSides}
                    placeholder={t('tape.sidesPlaceholder')}
                    multiline
                    numberOfLines={4}
                    maxLength={TAPE_SIDES_MAX_LENGTH}
                  />
                </Stack>

                <Stack gap={2}>
                  <Text
                    variant="caption"
                    tone="tertiary"
                    weight="600"
                    style={{ letterSpacing: 0.6 }}
                  >
                    {t('tape.dueDate').toUpperCase()}
                  </Text>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2] }}>
                    {TAPE_DUE_PRESETS.map((preset) => (
                      <Chip
                        key={preset.key}
                        label={t(`tape.${preset.key}`)}
                        selected={duePreset === preset.key}
                        onPress={() => setDuePreset(preset.key)}
                      />
                    ))}
                  </View>
                </Stack>
              </Stack>
            </ScrollView>

            {/* Sticky footer CTA */}
            <View
              style={{
                paddingHorizontal: space[5],
                paddingTop: space[3],
                borderTopWidth: StyleSheet.hairlineWidth,
                borderTopColor: theme.border,
              }}
            >
              <Button
                label={t('tape.sendCta')}
                variant="primary"
                size="lg"
                fullWidth
                loading={busy}
                disabled={!canSubmit}
                onPress={() => void handleSubmit()}
              />
            </View>
          </View>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
}
