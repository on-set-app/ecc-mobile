// =============================================================================
// Notification primer decision (A-16) — pure, no React, no native modules.
// -----------------------------------------------------------------------------
// HIG: explain what we notify about BEFORE the system permission prompt, and
// never show that explanation once the OS question has an answer.
//
//   granted                      → register silently (as every install did
//                                  before the primer existed)
//   denied / can't ask again     → nothing, ever
//   undetermined                 → the primer, but only on first arrival at a
//                                  home tab (never mid-onboarding), at most
//                                  PRIMER_MAX_SHOWS times per install, and
//                                  not again inside PRIMER_SNOOZE_DAYS
//   no permission API (Expo Go,
//   web)                         → nothing
//
// The show is recorded when the primer opens, so a swipe-away, a kill or
// "Not now" all count the same; "Not now" re-stamps the time.
// =============================================================================

/** Storage key for the primer's show count and last-shown time. */
export const PUSH_PRIMER_STORAGE_KEY = 'ecc.pushPrimer.v1';

/** The explainer screen (app/notification-primer.tsx). */
export const NOTIFICATION_PRIMER_ROUTE = '/notification-primer';

/** A-16 AC: "Appears at most twice per install." */
export const PRIMER_MAX_SHOWS = 2;

/** Days before a dismissed primer may appear once more. */
export const PRIMER_SNOOZE_DAYS = 14;

const DAY_MS = 24 * 60 * 60 * 1000;

/** The home tab roots — the "first arrival" moment (never mid-onboarding). */
export const PRIMER_HOME_PATHS: readonly string[] = ['/hub', '/projects', '/me'];

export type PushPermissionStatus = 'granted' | 'denied' | 'undetermined';

export interface PushPermission {
  status: PushPermissionStatus;
  canAskAgain: boolean;
}

export interface PrimerState {
  shows: number;
  /** Epoch ms of the last show (or "Not now"); null when never shown. */
  lastShownAt: number | null;
}

export const EMPTY_PRIMER_STATE: PrimerState = { shows: 0, lastShownAt: null };

export type PushAction = 'register' | 'show-primer' | 'none';

export interface PushDecisionInput {
  /** null when the permission API is unavailable (Expo Go, web). */
  permission: PushPermission | null;
  primer: PrimerState;
  /** The user is on a home tab root right now. */
  atHome: boolean;
  now: number;
}

export function decidePushAction({ permission, primer, atHome, now }: PushDecisionInput): PushAction {
  if (!permission) return 'none';
  if (permission.status === 'granted') return 'register';
  if (permission.status === 'denied' || !permission.canAskAgain) return 'none';
  if (!atHome) return 'none';
  if (primer.shows >= PRIMER_MAX_SHOWS) return 'none';
  if (primer.lastShownAt !== null && now - primer.lastShownAt < PRIMER_SNOOZE_DAYS * DAY_MS) {
    return 'none';
  }
  return 'show-primer';
}

export function recordPrimerShown(state: PrimerState, now: number): PrimerState {
  return { shows: state.shows + 1, lastShownAt: now };
}

/** Stored JSON → state; anything malformed reads as never shown. */
export function parsePrimerState(raw: string | null): PrimerState {
  if (!raw) return EMPTY_PRIMER_STATE;
  try {
    const value: unknown = JSON.parse(raw);
    if (typeof value !== 'object' || value === null || Array.isArray(value)) return EMPTY_PRIMER_STATE;
    const { shows, lastShownAt } = value as Record<string, unknown>;
    if (typeof shows !== 'number' || !Number.isInteger(shows) || shows < 0) return EMPTY_PRIMER_STATE;
    if (lastShownAt !== null && typeof lastShownAt !== 'number') return EMPTY_PRIMER_STATE;
    return { shows, lastShownAt };
  } catch {
    return EMPTY_PRIMER_STATE;
  }
}

/** Is this pathname the moment to offer the primer? */
export function isPrimerMoment(pathname: string): boolean {
  return PRIMER_HOME_PATHS.includes(pathname);
}
