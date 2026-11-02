import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import Svg, { Path } from 'react-native-svg';

import {
  Button,
  Chip,
  Input,
  KeyboardAvoider,
  Stack,
  Text,
  useSheetBottomPadding,
  useToast,
} from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { color, radius, space } from '@/src/design/tokens';
import { ApiError } from '@/src/lib/api';
import { API_ERROR_AUDIENCES, apiErrorCopy } from '@/src/lib/api-error-copy';
import { createTapeRequest, TAPE_ERROR_CODES } from '@/src/lib/tape-client';
import {
  dueAtForPresetDays,
  TAPE_DUE_PRESETS,
  type TapeDuePresetKey,
} from '@/src/lib/tape-dates';
import {
  EMPTY_TAPE_DRAFT,
  initialTapeDraft,
  markTapeDraftSent,
  saveTapeDraft,
} from '@/src/lib/tape-draft-store';
import type { TapeRequestView } from '@/src/shared/dto/tape-request';
import {
  TAPE_INSTRUCTIONS_MAX_LENGTH,
  TAPE_SIDES_MAX_LENGTH,
} from '@/src/shared/dto/tape-request';
import { isolate } from '@/src/lib/bidi';
import { useSession } from '@/src/store/session';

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
//
// Drafts (production round 1): whatever the producer typed survives the
// scrim, ✕, Android back and a TAPE_REQUEST_EXISTS bounce — see
// tape-draft-store. Only a successful send clears it. With no draft, the
// sheet opens with the producer's last brief on this application, or the
// last one they sent on the same role this session.
// =============================================================================

interface Props {
  visible: boolean;
  /** Application the tape is requested on (route param of the detail screen). */
  applicationId: string;
  /** Shown in the subtitle so the producer knows who they're asking. */
  talentName: string;
  /** Role the application is on — keys the "last brief sent" prefill. */
  roleId?: string | null;
  /** Newest earlier request on this application, for prefill. */
  previousRequest?: { instructions: string; sides: string | null } | null;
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
  roleId,
  previousRequest,
  onClose,
  onCreated,
  onAlreadyExists,
}: Props) {
  const { t } = useTranslation();
  const theme = useTheme();
  const toast = useToast();
  const bottomPadding = useSheetBottomPadding();
  const session = useSession();
  // Drafts are scoped to the signed-in producer (see tape-draft-store).
  const ownerId = session.status === 'signed-in' ? session.pair.user.id : null;

  const [instructions, setInstructions] = useState(EMPTY_TAPE_DRAFT.instructions);
  const [sides, setSides] = useState(EMPTY_TAPE_DRAFT.sides);
  const [duePreset, setDuePreset] = useState<TapeDuePresetKey>(EMPTY_TAPE_DRAFT.duePreset);
  const [busy, setBusy] = useState(false);
  // Set once a send succeeds so the save-on-change effect below cannot
  // write the just-sent text back as a fresh draft.
  const sentRef = useRef(false);
  // Which owner+application the fields currently hold a seed for. Until the
  // seed for the open sheet has landed, the fields still hold the previous
  // open's text (possibly another applicant's, or the brief just sent) and
  // must not be saved under this application.
  const seededForRef = useRef<string | null>(null);
  // True once the producer edits after the seed. An untouched prefill (the
  // last brief on this application or role) is not a draft.
  const editedRef = useRef(false);
  const draftKey = `${ownerId ?? ''}:${applicationId}`;
  const edit =
    <T,>(set: (value: T) => void) =>
    (value: T) => {
      editedRef.current = true;
      set(value);
    };

  // Seed on every open from the draft store (the Modal stays mounted
  // across open/close). The prefill sources are read only at open time —
  // a refetch while the sheet is up must not overwrite what is being typed.
  const previousRef = useRef(previousRequest);
  useEffect(() => {
    previousRef.current = previousRequest;
  }, [previousRequest]);
  useEffect(() => {
    if (!visible) return;
    const seed = initialTapeDraft({
      ownerId,
      applicationId,
      roleId,
      previousOnApplication: previousRef.current,
    });
    sentRef.current = false;
    editedRef.current = false;
    seededForRef.current = draftKey;
    setInstructions(seed.instructions);
    setSides(seed.sides);
    setDuePreset(seed.duePreset);
    setBusy(false);
  }, [visible, ownerId, applicationId, roleId, draftKey]);

  // Every edit is the draft. Saved while open, so however the sheet is
  // dismissed — scrim, ✕, hardware back, or the host unmounting — the text
  // is already safe. Only the producer's own edits on the seeded sheet count.
  useEffect(() => {
    if (!visible || sentRef.current || !editedRef.current) return;
    if (seededForRef.current !== draftKey) return;
    saveTapeDraft(ownerId, applicationId, { instructions, sides, duePreset });
  }, [visible, ownerId, applicationId, draftKey, instructions, sides, duePreset]);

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
      sentRef.current = true;
      markTapeDraftSent(ownerId, applicationId, { instructions, sides, duePreset }, roleId);
      toast.showSuccess(t('tape.sendSuccess', { name: isolate(talentName) }));
      onCreated(created);
      onClose();
    } catch (err) {
      if (err instanceof ApiError && err.code === TAPE_ERROR_CODES.Exists) {
        // The draft stays in the store — if the open request is cancelled
        // later, the producer's brief is still there.
        toast.showWarning(t('tape.alreadyRequested'));
        onAlreadyExists();
        onClose();
      } else {
        toast.showServerError(
          apiErrorCopy(err, t, {
          fallbackKey: 'tape.errors.createFailed',
          audience: API_ERROR_AUDIENCES.PRODUCER,
        }),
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
      navigationBarTranslucent
      onRequestClose={onClose}
    >
      <View style={{ flex: 1 }}>
        {/* Scrim — tapping outside the sheet dismisses. */}
        <Pressable
          style={[StyleSheet.absoluteFill, { backgroundColor: color.scrim.strong }]}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel={t('tape.closeA11y')}
        />
        <KeyboardAvoider style={{ justifyContent: 'flex-end' }}>
          <View
            style={{
              backgroundColor: theme.surface,
              borderTopLeftRadius: radius.lg,
              borderTopRightRadius: radius.lg,
              maxHeight: '88%',
              paddingBottom: bottomPadding,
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
                    onChangeText={edit(setInstructions)}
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
                    onChangeText={edit(setSides)}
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
                        onPress={() => edit(setDuePreset)(preset.key)}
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
        </KeyboardAvoider>
      </View>
    </Modal>
  );
}
