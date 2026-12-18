import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import {
  Chip,
  FieldError,
  FormMessage,
  FormSheet,
  Input,
  ListGroup,
  Stack,
  Text,
  useToast,
} from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { space } from '@/src/design/tokens';
import { useFormErrors } from '@/src/design/use-form-errors';
import { ApiError } from '@/src/lib/api';
import { apiErrorCopy } from '@/src/lib/api-error-copy';
import {
  BLOCK_PREVIEW_LOADING,
  blockPreviewLines,
  readBlockPreview,
  readBlockPreviewError,
  type BlockPreviewLine,
  type BlockPreviewState,
} from '@/src/lib/block-preview';
import { serverErrorToFormErrors, type FieldErrorMap } from '@/src/lib/form-errors';
import {
  BLOCK_FIELDS,
  BLOCK_NOTE_MAX,
  BlockNoteProblems,
  EMPTY_BLOCK_DRAFT,
  TALENT_BLOCK_LIMIT_CODE,
  blockNoteProblem,
  blockNoteRequired,
  runBlock,
  type BlockDraft,
  type BlockField,
  type BlockOutcome,
} from '@/src/lib/producer-block';
import { submitReport } from '@/src/lib/report-client';
import { blockProducer, getBlockPreview } from '@/src/lib/talent-client';
import { PrivacySwitchRow } from '@/src/screens/privacy/PrivacySwitchRow';
import { BlockReasonValues, type BlockReason } from '@/src/shared/dto/block';

// =============================================================================
// BlockProducerSheet — blocking a producer with a reason (round 4 set 3,
// SET3-CONTRACT Part 4, PLAN decision 7).
// -----------------------------------------------------------------------------
// What happens first (so the choice is informed), then an optional reason,
// a note (required for "Something else", its error under the field), and
// "Also report to ON-SET". Block is the red bar verb. A refusal the talent
// can fix sits under its field; the block cap is the one form message; any
// other failure is a toast. The result toast belongs to the caller
// (useProducerBlock), which gets the outcome.
//
// Simplification step 2: a block before the shoot ends cancels the accepted
// booking. While the sheet is open it asks the server which bookings that
// would be (block-preview) and names them in place of "bookings stay"; see
// src/lib/block-preview.ts for the lines. The sheet stays usable while it
// asks, and never shows a previous producer's (or a stale) answer.
// =============================================================================

export interface BlockProducerSheetProps {
  visible: boolean;
  producerId: string | undefined;
  producerName: string;
  onClose: () => void;
  onBlocked: (outcome: BlockOutcome) => void;
}

/** The lines before the bookings line(s), then the one after them. */
const WHAT_HAPPENS_BEFORE_KEYS = [
  'block.sheet.happens.search',
  'block.sheet.happens.applications',
  'block.sheet.happens.declined',
  'block.sheet.happens.chats',
] as const;
const WHAT_HAPPENS_AFTER_KEYS = ['block.sheet.happens.notice'] as const;

const BLOCK_ERROR_CODES = { [TALENT_BLOCK_LIMIT_CODE]: { copyKey: 'block.errors.limit' } } as const;

const BULLET_SIZE = 5;
/** Puts the bullet on the first line's centre for the subhead line height. */
const BULLET_NUDGE = 8;
/** How far one booking sits in under "Your N bookings … will be cancelled:". */
const NESTED_INDENT = space[4];

export function BlockProducerSheet({ visible, producerId, producerName, onClose, onBlocked }: BlockProducerSheetProps) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language === 'en' ? 'en' : 'ar';
  const preview = useBlockPreview(visible, producerId);
  const toast = useToast();
  const [draft, setDraft] = useState<BlockDraft>(EMPTY_BLOCK_DRAFT);
  const [busy, setBusy] = useState(false);
  // `busy` only lands on the next render; this stops a second tap in the
  // same frame from sending a second block.
  const inFlight = useRef(false);

  const noteProblem = blockNoteProblem(draft);
  const errors: FieldErrorMap<BlockField> = noteProblem
    ? {
        note:
          noteProblem === BlockNoteProblems.Required
            ? t('block.errors.noteRequired')
            : t('validation.generic.tooLong', { max: BLOCK_NOTE_MAX }),
      }
    : {};
  const form = useFormErrors({ order: BLOCK_FIELDS, errors, values: draft });

  const update = (next: Partial<BlockDraft>) => setDraft((prev) => ({ ...prev, ...next }));

  const close = () => {
    setDraft(EMPTY_BLOCK_DRAFT);
    form.setMessage(null);
    onClose();
  };

  const submit = async () => {
    if (!producerId || inFlight.current) return;
    if (!form.validate()) return;
    inFlight.current = true;
    form.setMessage(null);
    setBusy(true);
    try {
      const outcome = await runBlock(producerId, draft, { block: blockProducer, report: submitReport });
      setDraft(EMPTY_BLOCK_DRAFT);
      onBlocked(outcome);
    } catch (err) {
      const mapped =
        err instanceof ApiError
          ? serverErrorToFormErrors(err, t, { fields: BLOCK_FIELDS, codes: BLOCK_ERROR_CODES })
          : null;
      if (mapped) form.showServerErrors(mapped);
      else toast.showError(apiErrorCopy(err, t, { fallbackKey: 'block.errors.failed' }));
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  };

  const pickReason = (reason: BlockReason) => update({ reason: draft.reason === reason ? null : reason });
  const noteRequired = blockNoteRequired(draft.reason);
  const reasonError = form.errorFor('reason');

  return (
    <FormSheet
      visible={visible}
      title={t('block.confirmTitle', { name: producerName })}
      cancelLabel={t('common.cancel')}
      onCancel={close}
      busy={busy}
      verb={{ label: t('block.blockCta'), onPress: () => void submit(), tone: 'danger' }}
    >
      <FormMessage ref={form.messageRef()} message={form.message} />

      <WhatHappens bookingLines={blockPreviewLines(preview, lang)} />

      <Stack gap={2}>
        <Text variant="footnote" tone="secondary" accessibilityRole="header">
          {t('block.sheet.reasonLabel')}
        </Text>
        <View
          ref={form.fieldRef('reason')}
          collapsable={false}
          accessibilityRole="radiogroup"
          accessibilityLabel={t('block.sheet.reasonLabel')}
          style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2] }}
        >
          {BlockReasonValues.map((reason) => (
            <Chip
              key={reason}
              label={t(`block.reasons.${reason}`)}
              selected={draft.reason === reason}
              accessibilityRole="radio"
              accessibilityState={{ checked: draft.reason === reason, selected: draft.reason === reason, disabled: busy }}
              disabled={busy}
              onPress={() => pickReason(reason)}
            />
          ))}
        </View>
        {reasonError ? <FieldError ref={form.errorRef('reason')} message={reasonError} /> : null}
        <Text variant="footnote" tone="secondary">
          {t('block.sheet.reasonHelper')}
        </Text>
      </Stack>

      <Input
        ref={form.inputRef('note')}
        value={draft.note}
        onChangeText={(note) => update({ note })}
        onBlur={() => form.blur('note')}
        label={t(noteRequired ? 'block.sheet.noteLabelRequired' : 'block.sheet.noteLabel')}
        placeholder={t('block.sheet.notePlaceholder')}
        error={form.errorFor('note')}
        maxLength={BLOCK_NOTE_MAX}
        multiline
        numberOfLines={3}
        editable={!busy}
      />

      <ListGroup>
        <PrivacySwitchRow
          title={t('block.sheet.alsoReport')}
          hint={t('block.sheet.alsoReportHint')}
          value={draft.alsoReport}
          disabled={busy}
          onValueChange={(alsoReport) => update({ alsoReport })}
        />
      </ListGroup>
    </FormSheet>
  );
}

/**
 * Asks which bookings a block would cancel, each time the sheet opens for a
 * producer. Starts (and restarts) as loading, so the answer for another
 * producer, or from an earlier open, is never on screen.
 */
function useBlockPreview(visible: boolean, producerId: string | undefined): BlockPreviewState {
  const [preview, setPreview] = useState<{ key: string | null; state: BlockPreviewState }>({
    key: null,
    state: BLOCK_PREVIEW_LOADING,
  });
  const key = visible && producerId ? producerId : null;

  useEffect(() => {
    if (!key) return;
    let cancelled = false;
    getBlockPreview(key)
      .then((payload) => {
        if (!cancelled) setPreview({ key, state: readBlockPreview(payload, key) });
      })
      .catch((err: unknown) => {
        if (!cancelled) setPreview({ key, state: readBlockPreviewError(err) });
      });
    return () => {
      cancelled = true;
      setPreview({ key: null, state: BLOCK_PREVIEW_LOADING });
    };
  }, [key]);

  return preview.key === key ? preview.state : BLOCK_PREVIEW_LOADING;
}

interface WhatHappensLine {
  readonly id: string;
  readonly text: string;
  readonly nested: boolean;
}

/** The consequences, one short line each, read as a list. */
function WhatHappens({ bookingLines }: { bookingLines: readonly BlockPreviewLine[] }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const line = (key: string): WhatHappensLine => ({ id: key, text: t(key), nested: false });
  const lines: WhatHappensLine[] = [
    ...WHAT_HAPPENS_BEFORE_KEYS.map(line),
    ...bookingLines.map((booking, index) => ({
      id: `${booking.key}-${index}`,
      text: booking.options ? t(booking.key, booking.options) : t(booking.key),
      nested: booking.nested === true,
    })),
    ...WHAT_HAPPENS_AFTER_KEYS.map(line),
  ];
  return (
    <Stack gap={2}>
      <Text variant="footnote" tone="secondary" accessibilityRole="header">
        {t('block.sheet.happensTitle')}
      </Text>
      {lines.map(({ id, text, nested }) => (
        <View
          key={id}
          style={{
            flexDirection: 'row',
            alignItems: 'flex-start',
            gap: space[2],
            paddingStart: nested ? NESTED_INDENT : 0,
          }}
        >
          <View
            style={{
              width: BULLET_SIZE,
              height: BULLET_SIZE,
              borderRadius: BULLET_SIZE / 2,
              marginTop: BULLET_NUDGE,
              backgroundColor: theme.text.secondary,
            }}
          />
          <Text variant="subhead" style={{ flex: 1 }}>
            {text}
          </Text>
        </View>
      ))}
    </Stack>
  );
}
