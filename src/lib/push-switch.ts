import type { NotificationSettings } from '../shared/dto/notification';

import { ApiError } from './api';

// =============================================================================
// The account's push switch (contract B8): Settings → Notifications.
// -----------------------------------------------------------------------------
// GET /v1/me/notification-settings is read on every focus of Settings; a
// flip shows at once and is sent with PATCH { pushEnabled }, then the
// server's answer stands. A refused PATCH puts the switch back where it was
// and hands the error to the screen (a toast; ACCOUNT_SUSPENDED gets the
// suspended line). The switch is disabled while a change is on its way, so
// changes never overlap, and a read that started before a change, or while
// one was saving, never overwrites it.
//
// States:
//   unknown — not read yet, or the read failed: the screen keeps the
//             device's On / Off line, as before B8;
//   missing — the read answered 404 (a server from before B8): no switch;
//   ready   — the account's setting, and whether a change is being saved.
// =============================================================================

export type PushSwitchState =
  | { readonly kind: 'unknown' }
  | { readonly kind: 'missing' }
  | { readonly kind: 'ready'; readonly pushEnabled: boolean; readonly saving: boolean };

export interface PushSwitchDeps {
  read: () => Promise<NotificationSettings>;
  write: (input: NotificationSettings) => Promise<NotificationSettings>;
}

export type PushChangeResult = { readonly ok: true } | { readonly ok: false; readonly error: unknown };

export interface PushSwitch {
  getState: () => PushSwitchState;
  subscribe: (listener: () => void) => () => void;
  /** Read the account's setting (on focus). Never throws. */
  refresh: () => Promise<void>;
  /** Flip the switch; on a refusal it goes back and the error is returned. */
  change: (pushEnabled: boolean) => Promise<PushChangeResult>;
}

const NOT_FOUND_STATUS = 404;
const UNKNOWN: PushSwitchState = { kind: 'unknown' };
const MISSING: PushSwitchState = { kind: 'missing' };

const ready = (pushEnabled: boolean, saving: boolean): PushSwitchState => ({ kind: 'ready', pushEnabled, saving });

export function createPushSwitch(deps: PushSwitchDeps): PushSwitch {
  let state: PushSwitchState = UNKNOWN;
  /**
   * Bumped when a change starts and again when it settles, so a read begun
   * before a change, or during its save, is dropped.
   */
  let changes = 0;
  const listeners = new Set<() => void>();

  const set = (next: PushSwitchState) => {
    state = next;
    for (const listener of listeners) listener();
  };

  return {
    getState: () => state,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    refresh: async () => {
      const startedAt = changes;
      try {
        const settings = await deps.read();
        if (startedAt === changes) set(ready(settings.pushEnabled, false));
      } catch (err) {
        if (err instanceof ApiError && err.status === NOT_FOUND_STATUS) set(MISSING);
        // Any other failure keeps what is shown; the next focus reads again.
      }
    },
    change: async (pushEnabled) => {
      if (state.kind !== 'ready' || state.saving) return { ok: true };
      const before = state.pushEnabled;
      changes += 1;
      set(ready(pushEnabled, true));
      try {
        const saved = await deps.write({ pushEnabled });
        changes += 1;
        set(ready(saved.pushEnabled, false));
        return { ok: true };
      } catch (error) {
        changes += 1;
        set(ready(before, false));
        return { ok: false, error };
      }
    },
  };
}
