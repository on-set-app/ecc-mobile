import * as Clipboard from 'expo-clipboard';
import { useCallback, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Share } from 'react-native';

import { useToast } from '@/src/design/components';
import { ApiError } from '@/src/lib/api';
import { API_ERROR_AUDIENCES, apiErrorCopy } from '@/src/lib/api-error-copy';
import { updateClientLink } from '@/src/lib/client-link-client';
import { clientLinkErrorMessage, extendPatch, shareMessage } from '@/src/lib/client-links';
import type { ClientLinkView, UpdateClientLinkInput } from '@/src/shared/dto/client-link';

// =============================================================================
// Copy, Share, Turn off (with Undo = turn back on), Turn on and Extend for a
// client link. Shared by R-18 and the link detail screen so both say the
// same thing. Turning off is sent at once (the link must stop working the
// moment the producer says so); Undo is a second PATCH that turns it back on.
// One request per link at a time: a second tap, or an Undo tapped while the
// turn-off is still in flight, is ignored rather than racing it.
// =============================================================================

export interface ClientLinkActions {
  /** Whether a request is in flight for this link, so its buttons can wait. */
  isBusy: (linkId: string) => boolean;
  copy: (link: ClientLinkView) => Promise<void>;
  share: (link: ClientLinkView) => Promise<void>;
  turnOff: (link: ClientLinkView) => Promise<void>;
  turnOn: (link: ClientLinkView) => Promise<void>;
  extend: (link: ClientLinkView) => Promise<void>;
}

export function useClientLinkActions(onChanged: (link: ClientLinkView) => void): ClientLinkActions {
  const { t } = useTranslation();
  const toast = useToast();
  // The ref is the guard (read synchronously); the state re-renders buttons.
  const inFlightRef = useRef<Set<string>>(new Set());
  const [busyIds, setBusyIds] = useState<ReadonlySet<string>>(() => new Set());

  const errorCopy = useCallback(
    (err: unknown) => {
      return (
        clientLinkErrorMessage(err instanceof ApiError ? err.code : undefined, t) ??
        apiErrorCopy(err, t, {
          fallbackKey: 'clientLinks.errors.update',
          audience: API_ERROR_AUDIENCES.PRODUCER,
        })
      );
    },
    [t],
  );

  /**
   * One PATCH; the updated link goes back to the screen. Null on failure
   * (already toasted) or when this link already has a request in flight.
   */
  const patch = useCallback(
    async (link: ClientLinkView, input: UpdateClientLinkInput): Promise<ClientLinkView | null> => {
      const inFlight = inFlightRef.current;
      if (inFlight.has(link.id)) return null;
      inFlight.add(link.id);
      setBusyIds(new Set(inFlight));
      try {
        const updated = await updateClientLink(link.id, input);
        onChanged(updated);
        return updated;
      } catch (err) {
        toast.showError(errorCopy(err));
        return null;
      } finally {
        inFlight.delete(link.id);
        setBusyIds(new Set(inFlight));
      }
    },
    [errorCopy, onChanged, toast],
  );

  const isBusy = useCallback((linkId: string) => busyIds.has(linkId), [busyIds]);

  const copy = useCallback(
    async (link: ClientLinkView) => {
      try {
        await Clipboard.setStringAsync(link.url);
        toast.showSuccess(t('clientLinks.copied'));
      } catch {
        toast.showError(t('common.errorGeneric'));
      }
    },
    [t, toast],
  );

  const share = useCallback(
    async (link: ClientLinkView) => {
      try {
        await Share.share({ message: shareMessage(link, t) });
      } catch {
        // No share sheet (web, a locked-down device): copying still gets the
        // link out, and the toast says so.
        await Clipboard.setStringAsync(link.url).catch(() => undefined);
        toast.showError(t('clientLinks.errors.share'));
      }
    },
    [t, toast],
  );

  const turnOn = useCallback(
    async (link: ClientLinkView) => {
      if (await patch(link, { disabled: false })) toast.showSuccess(t('clientLinks.backOn'));
    },
    [patch, t, toast],
  );

  const turnOff = useCallback(
    async (link: ClientLinkView) => {
      const updated = await patch(link, { disabled: true });
      if (!updated) return;
      toast.showSuccess(t('clientLinks.turnedOff'), {
        action: { label: t('common.undo'), onPress: () => void turnOn(updated) },
      });
    },
    [patch, t, toast, turnOn],
  );

  const extend = useCallback(
    async (link: ClientLinkView) => {
      if (await patch(link, extendPatch(link))) toast.showSuccess(t('clientLinks.extended'));
    },
    [patch, t, toast],
  );

  return { isBusy, copy, share, turnOff, turnOn, extend };
}
