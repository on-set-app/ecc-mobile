import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useConfirmSheet, useToast } from '@/src/design/components';
import { apiErrorCopy } from '@/src/lib/api-error-copy';
import { notifyBookingDataChanged } from '@/src/lib/booking-data-events';
import {
  blockResultSummary,
  blockResultText,
  blockResultToastMs,
  type BlockOutcome,
} from '@/src/lib/producer-block';
import { getOwnTalentProfile, unblockProducer } from '@/src/lib/talent-client';

import type { BlockProducerSheetProps } from './BlockProducerSheet';

// =============================================================================
// Talent-side Block / Unblock of a producer (QA 2026-11-02: the API existed,
// the app had no way to reach it).
// -----------------------------------------------------------------------------
// Initial state comes from the owner-only `blockedProducerIds` on
// /talents/me. A server that does not send it yet starts every producer as
// "not blocked"; blocking again is idempotent server-side, so the worst
// case is offering Block for someone already blocked.
//
// Round 4 set 3 (SET3-CONTRACT Part 4): Block opens BlockProducerSheet (a
// reason, a note, "also report", and what the block does); the screen
// renders it once with `sheetProps`. Its result is one toast that says what
// the cascade did. Unblock keeps the confirm sheet.
// =============================================================================

export interface ProducerBlockApi {
  blocked: boolean;
  busy: boolean;
  /** Block: opens the block sheet. Unblock: confirms, then unblocks. */
  requestToggle: (producerName?: string) => void;
  /** Spread onto the screen's one `<BlockProducerSheet />`. */
  sheetProps: BlockProducerSheetProps;
}

export interface ProducerBlockOptions {
  /** Fires after a block or unblock succeeds, with the new state. */
  onChange?: (blocked: boolean) => void;
}

export function useProducerBlock(
  producerId: string | undefined,
  enabled: boolean,
  options: ProducerBlockOptions = {},
): ProducerBlockApi {
  const { t } = useTranslation();
  // Latest callback without re-creating `run` on every render.
  const onChangeRef = useRef(options.onChange);
  useEffect(() => {
    onChangeRef.current = options.onChange;
  }, [options.onChange]);
  const toast = useToast();
  const confirmSheet = useConfirmSheet();
  const [blocked, setBlocked] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!enabled || !producerId) return;
    let cancelled = false;
    getOwnTalentProfile()
      .then((profile) => {
        if (!cancelled) setBlocked(profile.blockedProducerIds?.includes(producerId) ?? false);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [enabled, producerId]);

  // The name outlives `open`, so the title holds while the sheet slides away.
  const [sheet, setSheet] = useState({ open: false, name: '' });

  const unblock = useCallback(async () => {
    if (!producerId) return;
    setBusy(true);
    try {
      await unblockProducer(producerId);
      setBlocked(false);
      onChangeRef.current?.(false);
      notifyBookingDataChanged();
      toast.showSuccess(t('block.unblockedToast'));
    } catch (err) {
      toast.showError(apiErrorCopy(err, t, { fallbackKey: 'block.errors.failed' }));
    } finally {
      setBusy(false);
    }
  }, [producerId, t, toast]);

  const onBlocked = useCallback(
    (outcome: BlockOutcome) => {
      setSheet((prev) => ({ ...prev, open: false }));
      setBlocked(true);
      onChangeRef.current?.(true);
      // The block cancelled upcoming bookings and closed the chats: the
      // hub, the bookings lists and the inbox re-read now.
      notifyBookingDataChanged();
      const summary = blockResultSummary(outcome);
      const message = blockResultText(summary, (key, options) => t(key, options));
      const durationMs = blockResultToastMs(summary);
      if (summary.severity === 'warning') toast.showWarning(message, { durationMs });
      else toast.showSuccess(message, { durationMs });
    },
    [t, toast],
  );

  const requestToggle = useCallback(
    (producerName?: string) => {
      if (busy) return;
      const name = producerName ?? t('block.thisProducer');
      if (!blocked) {
        setSheet({ open: true, name });
        return;
      }
      confirmSheet.show({
        title: t('block.unblockTitle', { name }),
        message: t('block.unblockBody'),
        cancelLabel: t('common.cancel'),
        actions: [{ label: t('block.unblockCta'), variant: 'primary', onPress: () => void unblock() }],
      });
    },
    [blocked, busy, confirmSheet, t, unblock],
  );

  const sheetProps: BlockProducerSheetProps = {
    visible: sheet.open,
    producerId,
    producerName: sheet.name,
    onClose: () => setSheet((prev) => ({ ...prev, open: false })),
    onBlocked,
  };

  return { blocked, busy, requestToggle, sheetProps };
}
