import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useConfirmSheet, useToast } from '@/src/design/components';
import { apiErrorCopy } from '@/src/lib/api-error-copy';
import { blockProducer, getOwnTalentProfile, unblockProducer } from '@/src/lib/talent-client';

// =============================================================================
// Talent-side Block / Unblock of a producer (QA 2026-11-02: the API existed,
// the app had no way to reach it).
// -----------------------------------------------------------------------------
// Initial state comes from the owner-only `blockedProducerIds` on
// /talents/me. A server that does not send it yet starts every producer as
// "not blocked"; blocking again is idempotent server-side, so the worst
// case is offering Block for someone already blocked.
// =============================================================================

export interface ProducerBlockApi {
  blocked: boolean;
  busy: boolean;
  /** Confirms first, then blocks or unblocks. */
  requestToggle: (producerName?: string) => void;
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

  const run = useCallback(
    async (next: boolean) => {
      if (!producerId) return;
      setBusy(true);
      try {
        await (next ? blockProducer(producerId) : unblockProducer(producerId));
        setBlocked(next);
        onChangeRef.current?.(next);
        toast.showSuccess(t(next ? 'block.blockedToast' : 'block.unblockedToast'));
      } catch (err) {
        toast.showError(apiErrorCopy(err, t, { fallbackKey: 'block.errors.failed' }));
      } finally {
        setBusy(false);
      }
    },
    [producerId, t, toast],
  );

  const requestToggle = useCallback(
    (producerName?: string) => {
      if (busy) return;
      const next = !blocked;
      confirmSheet.show({
        title: t(next ? 'block.confirmTitle' : 'block.unblockTitle', {
          name: producerName ?? t('block.thisProducer'),
        }),
        message: t(next ? 'block.confirmBody' : 'block.unblockBody'),
        cancelLabel: t('common.cancel'),
        actions: [
          {
            label: t(next ? 'block.blockCta' : 'block.unblockCta'),
            variant: next ? 'destructive' : 'primary',
            onPress: () => void run(next),
          },
        ],
      });
    },
    [blocked, busy, confirmSheet, run, t],
  );

  return { blocked, busy, requestToggle };
}
