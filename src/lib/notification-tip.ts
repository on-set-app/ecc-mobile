import type { PrimerState, PushPermission } from './notification-primer';

// =============================================================================
// "Notifications are off" tips (round 4, C2) — pure, no React, no native
// modules.
// -----------------------------------------------------------------------------
// The first ask is the primer (./notification-primer). Once iOS has answered
// "no", or the primer was waved away, nothing in the app used to mention
// notifications again. These tips do, at the moments a notification would
// have paid off.
//
// A tip shows only when
//   1. the OS says notifications are off (anything but granted; never when
//      the permission API is unavailable — Expo Go, web), and
//   2. the first-run explainer has had its chance (`primerHadItsChance`), so
//      a tip never jumps ahead of the primer on a fresh install.
//
// Placements:
//   inbox, settings      always shown while off. Not throttled, not
//                        dismissible. Settings is a status row ("Off"), not a
//                        prompt, so it is exempt from rule 2.
//   application-sent,
//   project-submitted,
//   messages             "moment" tips: at most ONE per app session across
//                        all three (the first to appear takes the session),
//                        each dismissible for TIP_DISMISS_DAYS, per placement.
//                        application-sent also needs its trigger: an
//                        application actually sent this session.
//
// The button does the most direct thing the OS still allows:
//   undetermined, can ask         → our explainer, then the OS prompt
//   Android, denied, can ask      → the OS prompt directly
//   anything else                 → the system Settings page
// =============================================================================

/** Storage key for the per-placement "dismissed at" map (epoch ms). */
export const NOTIFICATION_TIP_DISMISSALS_STORAGE_KEY = 'ecc.notificationTipDismissals.v1';

/** A dismissed moment tip stays away this long. */
export const TIP_DISMISS_DAYS = 30;

const DAY_MS = 24 * 60 * 60 * 1000;

/** `Platform.OS` value on which a denied permission may still be re-asked. */
const ANDROID = 'android';

export const TipPlacements = {
  Inbox: 'inbox',
  Settings: 'settings',
  ApplicationSent: 'application-sent',
  ProjectSubmitted: 'project-submitted',
  Messages: 'messages',
} as const;
export type TipPlacement = (typeof TipPlacements)[keyof typeof TipPlacements];

/** Throttled to one per session, dismissible for TIP_DISMISS_DAYS. */
export const MOMENT_TIP_PLACEMENTS: readonly TipPlacement[] = [
  TipPlacements.ApplicationSent,
  TipPlacements.ProjectSubmitted,
  TipPlacements.Messages,
];

/** Moment tips whose screen outlives the moment, so the moment is signalled. */
const TRIGGERED_TIP_PLACEMENTS: readonly TipPlacement[] = [TipPlacements.ApplicationSent];

/** Status rows the user went looking for; shown before the primer too. */
const STATUS_TIP_PLACEMENTS: readonly TipPlacement[] = [TipPlacements.Settings];

export function isMomentTipPlacement(placement: TipPlacement): boolean {
  return MOMENT_TIP_PLACEMENTS.includes(placement);
}

export const TipActions = {
  /** Open our explainer; its Continue asks the OS. */
  Primer: 'primer',
  /** Ask the OS directly (Android lets a denied app ask once more). */
  AskOs: 'ask-os',
  /** Only the system Settings page can change the answer now. */
  OpenSettings: 'open-settings',
} as const;
export type TipAction = (typeof TipActions)[keyof typeof TipActions];

export const TipButtons = {
  TurnOn: 'turn-on',
  OpenSettings: 'open-settings',
} as const;
export type TipButton = (typeof TipButtons)[keyof typeof TipButtons];

/** What this app session has already done about moment tips (in memory). */
export interface TipSession {
  /** The moment placement that took this session's one slot. */
  claimedBy: TipPlacement | null;
  /** Triggered placements whose moment happened this session. */
  triggered: readonly TipPlacement[];
}

export const EMPTY_TIP_SESSION: TipSession = { claimedBy: null, triggered: [] };

/** Placement → epoch ms of its last dismissal. */
export type TipDismissals = Partial<Record<TipPlacement, number>>;

export interface TipDecisionInput {
  /** null when the permission is unknown or its API unavailable. */
  permission: PushPermission | null;
  /** `Platform.OS`. */
  platform: string;
  primer: PrimerState;
  placement: TipPlacement;
  /** Epoch ms this placement was last dismissed; null when never. */
  dismissedAt: number | null;
  session: TipSession;
  now: number;
}

export type TipDecision = { show: false } | { show: true; action: TipAction; button: TipButton };

const HIDDEN: TipDecision = { show: false };

/**
 * Has the first-run explainer had its chance? True when it can no longer be
 * the first thing to raise the subject:
 *   - the OS already has an answer (denied, or it will not ask again), so the
 *     primer will never auto-show (`decidePushAction` returns 'none'); or
 *   - the primer has opened at least once on this install — auto-shown
 *     (`shows` ≥ 1) or opened by the user and answered "Not now"
 *     (`lastShownAt` stamped).
 * False only while the OS can still be asked and the primer has never been
 * seen: its automatic first show on Home is still to come.
 */
export function primerHadItsChance(permission: PushPermission, primer: PrimerState): boolean {
  if (permission.status === 'denied' || !permission.canAskAgain) return true;
  return primer.shows > 0 || primer.lastShownAt !== null;
}

export function tipActionFor(permission: PushPermission, platform: string): TipAction {
  if (!permission.canAskAgain) return TipActions.OpenSettings;
  if (permission.status === 'undetermined') return TipActions.Primer;
  if (permission.status === 'denied' && platform === ANDROID) return TipActions.AskOs;
  return TipActions.OpenSettings;
}

export function tipButtonFor(action: TipAction): TipButton {
  return action === TipActions.OpenSettings ? TipButtons.OpenSettings : TipButtons.TurnOn;
}

export function isTipDismissed(dismissedAt: number | null, now: number): boolean {
  return dismissedAt !== null && now - dismissedAt < TIP_DISMISS_DAYS * DAY_MS;
}

export function decideNotificationTip(input: TipDecisionInput): TipDecision {
  const { permission, platform, primer, placement, dismissedAt, session, now } = input;
  if (!permission || permission.status === 'granted') return HIDDEN;
  if (!STATUS_TIP_PLACEMENTS.includes(placement) && !primerHadItsChance(permission, primer)) return HIDDEN;

  if (isMomentTipPlacement(placement)) {
    if (TRIGGERED_TIP_PLACEMENTS.includes(placement) && !session.triggered.includes(placement)) return HIDDEN;
    if (isTipDismissed(dismissedAt, now)) return HIDDEN;
    if (session.claimedBy !== null && session.claimedBy !== placement) return HIDDEN;
  }

  const action = tipActionFor(permission, platform);
  return { show: true, action, button: tipButtonFor(action) };
}

/**
 * Should this screen take the session's one moment-tip slot now? Only for a
 * moment tip that is showing on the screen the user is looking at: tab
 * screens stay mounted, and one that was never seen must not use the slot up.
 */
export function shouldClaimTipSession(input: {
  decision: TipDecision;
  placement: TipPlacement;
  focused: boolean;
}): boolean {
  return input.focused && input.decision.show && isMomentTipPlacement(input.placement);
}

/** A shown moment tip takes the session's one slot; the first claim wins. */
export function claimTipSession(session: TipSession, placement: TipPlacement): TipSession {
  if (!isMomentTipPlacement(placement) || session.claimedBy !== null) return session;
  return { ...session, claimedBy: placement };
}

/** Record that a triggered placement's moment happened this session. */
export function triggerTipMoment(session: TipSession, placement: TipPlacement): TipSession {
  if (session.triggered.includes(placement)) return session;
  return { ...session, triggered: [...session.triggered, placement] };
}

/** Stored JSON → dismissals; anything malformed reads as nothing dismissed. */
export function parseTipDismissals(raw: string | null): TipDismissals {
  if (!raw) return {};
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return {};
  }
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return {};
  const stored = value as Record<string, unknown>;
  const out: TipDismissals = {};
  for (const placement of MOMENT_TIP_PLACEMENTS) {
    const at = stored[placement];
    if (typeof at === 'number' && Number.isFinite(at) && at >= 0) out[placement] = at;
  }
  return out;
}

/** The slice of AsyncStorage the dismissal store needs. */
export interface TipStorage {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
}

export interface TipDismissalStore {
  read(): Promise<TipDismissals>;
  /** Stamp `placement` as dismissed now; resolves with the new map. */
  dismiss(placement: TipPlacement): Promise<TipDismissals>;
}

/**
 * Persisted per-placement dismissals. Storage failures are swallowed: the
 * worst case is a tip that comes back sooner than 30 days.
 */
export function createTipDismissalStore(deps: { storage: TipStorage; now: () => number }): TipDismissalStore {
  const read = async (): Promise<TipDismissals> => {
    try {
      return parseTipDismissals(await deps.storage.getItem(NOTIFICATION_TIP_DISMISSALS_STORAGE_KEY));
    } catch {
      return {};
    }
  };

  // Each dismissal is a read-modify-write of one key; run them in turn so
  // two at once cannot lose one.
  let queue: Promise<unknown> = Promise.resolve();

  const write = async (placement: TipPlacement): Promise<TipDismissals> => {
    const next: TipDismissals = { ...(await read()), [placement]: deps.now() };
    try {
      await deps.storage.setItem(NOTIFICATION_TIP_DISMISSALS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Best-effort; the caller still hides the tip for this session.
    }
    return next;
  };

  return {
    read,
    dismiss(placement) {
      const run = queue.then(() => write(placement));
      queue = run.catch(() => undefined);
      return run;
    },
  };
}

export interface TipSessionStore {
  getSnapshot(): TipSession;
  subscribe(listener: () => void): () => void;
  claim(placement: TipPlacement): void;
  trigger(placement: TipPlacement): void;
}

/** In-memory session state, shaped for `useSyncExternalStore`. */
export function createTipSessionStore(): TipSessionStore {
  let state = EMPTY_TIP_SESSION;
  const listeners = new Set<() => void>();
  const set = (next: TipSession) => {
    if (next === state) return;
    state = next;
    listeners.forEach((listener) => listener());
  };
  return {
    getSnapshot: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    claim: (placement) => set(claimTipSession(state, placement)),
    trigger: (placement) => set(triggerTipMoment(state, placement)),
  };
}
