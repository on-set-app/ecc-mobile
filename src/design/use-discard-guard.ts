import { useIsFocused, usePreventRemove } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useConfirmSheet } from '@/src/design/components';
import { DISCARD_GUARD, discardGuard } from '@/src/lib/unsaved-changes';

// =============================================================================
// useDiscardGuard — "Discard your changes?" before an edit form is left with
// unsaved changes (rules: src/lib/unsaved-changes.ts).
// -----------------------------------------------------------------------------
// One mechanism for every way out: the header Back (it navigates as usual),
// the iOS edge swipe and Android's back all remove the screen, and
// usePreventRemove holds that removal (the native stack turns it into
// preventNativeDismiss, so the swipe stops instead of half-completing) and
// asks with the profile.discard.* sheet. Discard lets the held action
// through; Keep editing stays.
//
// While a save is in flight (`busy`) leaving is held without a question:
// a swipe then would pop the page, and the save's own navigation would pop
// the one behind it.
//
// A screen that leaves on purpose — after a successful save, on sign-out —
// calls `allowLeave()` first, so it never asks.
// =============================================================================

const NOOP = () => undefined;

export interface DiscardGuardOptions {
  /** Something typed that is not saved. */
  readonly dirty: boolean;
  /** A save in flight. */
  readonly busy?: boolean;
  /** False while loading or after a failed load. */
  readonly enabled?: boolean;
}

export function useDiscardGuard({ dirty, busy = false, enabled = true }: DiscardGuardOptions): {
  allowLeave: () => void;
} {
  const { t } = useTranslation();
  const confirmSheet = useConfirmSheet();
  const focused = useIsFocused();
  // Never reset: the screen is on its way out.
  const [released, setReleased] = useState(false);
  // usePreventRemove's release, which exists only after the hook below runs.
  const disablePreventionRef = useRef<() => void>(NOOP);

  const allowLeave = useCallback(() => {
    setReleased(true);
    disablePreventionRef.current();
  }, []);

  const guard = discardGuard({ enabled, focused, released, dirty, busy });

  const disablePrevention = usePreventRemove(guard !== DISCARD_GUARD.OFF, ({ repeat }) => {
    if (guard !== DISCARD_GUARD.ASK) return;
    confirmSheet.show({
      title: t('profile.discard.title'),
      message: t('profile.discard.body'),
      actions: [
        {
          label: t('profile.discard.confirm'),
          variant: 'destructive',
          // Lifted in the same handler that lets the action through.
          onPress: () => {
            setReleased(true);
            repeat();
          },
        },
      ],
      cancelLabel: t('profile.discard.keepEditing'),
    });
  });

  useEffect(() => {
    disablePreventionRef.current = disablePrevention;
  }, [disablePrevention]);

  return { allowLeave };
}
