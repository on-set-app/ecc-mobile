import AsyncStorage from '@react-native-async-storage/async-storage';
import { useFocusEffect, useIsFocused, useRouter } from 'expo-router';
import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, Platform } from 'react-native';

import { useToast } from '@/src/design/components';
import { NOTIFICATION_PRIMER_ROUTE, type PrimerState } from '@/src/lib/notification-primer';
import {
  TipActions,
  TipPlacements,
  createTipDismissalStore,
  createTipSessionStore,
  decideNotificationTip,
  shouldClaimTipSession,
  type TipDecision,
  type TipDismissals,
  type TipPlacement,
} from '@/src/lib/notification-tip';
import { readPrimerState, requestPushPermission } from '@/src/lib/push-registration';
import { refreshPushPermission, usePushPermission } from '@/src/lib/use-push-permission';

// =============================================================================
// useNotificationsOffTip (round 4, C2) — the thin React side of the
// "notifications are off" tips. Every rule is in src/lib/notification-tip.ts
// (`decideNotificationTip`); this reads its inputs and runs the action.
// -----------------------------------------------------------------------------
// "Session" is the life of the JS process: the one-moment-tip-per-session
// slot lives in memory and is not reset by signing out.
// =============================================================================

const tipSession = createTipSessionStore();
const tipDismissals = createTipDismissalStore({ storage: AsyncStorage, now: Date.now });

const HIDDEN: TipDecision = { show: false };

interface TipInputs {
  primer: PrimerState;
  dismissals: TipDismissals;
  now: number;
}

/** A talent just sent an application: the moment for its tip. */
export function noteApplicationSent(): void {
  tipSession.trigger(TipPlacements.ApplicationSent);
}

export interface NotificationsOffTip {
  decision: TipDecision;
  /** The OS prompt is up (Android's direct ask). */
  busy: boolean;
  onAction: () => void;
  onDismiss: () => void;
}

export function useNotificationsOffTip(placement: TipPlacement): NotificationsOffTip {
  const { t } = useTranslation();
  const router = useRouter();
  const toast = useToast();
  const permission = usePushPermission();
  const focused = useIsFocused();
  const session = useSyncExternalStore(tipSession.subscribe, tipSession.getSnapshot, tipSession.getSnapshot);
  // Read together on focus; `now` is that moment's clock, which is exact
  // enough for a 30-day window and keeps the render pure.
  const [inputs, setInputs] = useState<TipInputs | null>(null);
  const [busy, setBusy] = useState(false);

  // Coming back from our explainer does not change AppState, so the
  // permission and the primer's record are re-read on every focus as well.
  useFocusEffect(
    useCallback(() => {
      let live = true;
      void refreshPushPermission();
      void Promise.all([readPrimerState(), tipDismissals.read()]).then(([primer, dismissals]) => {
        if (live) setInputs({ primer, dismissals, now: Date.now() });
      });
      return () => {
        live = false;
      };
    }, []),
  );

  const decision = inputs
    ? decideNotificationTip({
        permission,
        platform: Platform.OS,
        primer: inputs.primer,
        placement,
        dismissedAt: inputs.dismissals[placement] ?? null,
        session,
        now: inputs.now,
      })
    : HIDDEN;

  // A moment tip that is showing on the focused screen takes the session's
  // one slot (a no-op once the slot is taken). A tab that is mounted but not
  // in front must not: its tip was never seen.
  const claims = shouldClaimTipSession({ decision, placement, focused });
  useEffect(() => {
    if (claims) tipSession.claim(placement);
  }, [claims, placement]);

  const action = decision.show ? decision.action : null;

  const onAction = useCallback(() => {
    if (!action || busy) return;
    if (action === TipActions.Primer) {
      // User-initiated, so the primer's auto-show cap and snooze (which live
      // in resolvePushAction) do not apply: open the screen directly.
      router.push(NOTIFICATION_PRIMER_ROUTE as never);
      return;
    }
    if (action === TipActions.OpenSettings) {
      // Nothing to do if the OS will not open it; the tip stays put.
      void Linking.openSettings().catch(() => undefined);
      return;
    }
    setBusy(true);
    void (async () => {
      try {
        const after = await requestPushPermission();
        // The watcher sees the new answer and registers the device.
        await refreshPushPermission();
        if (after?.status === 'granted') toast.showSuccess(t('notifPrimer.turnedOn'));
      } finally {
        setBusy(false);
      }
    })();
  }, [action, busy, router, t, toast]);

  const onDismiss = useCallback(() => {
    void tipDismissals.dismiss(placement).then((dismissals) => {
      setInputs((prev) => (prev ? { ...prev, dismissals, now: Date.now() } : prev));
    });
  }, [placement]);

  return { decision, busy, onAction, onDismiss };
}
