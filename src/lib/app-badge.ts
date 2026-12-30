import Constants from 'expo-constants';

import type { UnreadCountResult } from '../shared/dto/notification';
import type { SessionState } from '../store/session';
import { getAccessToken } from '../store/session';

import { getUnreadNotificationCount } from './notification-client';

// =============================================================================
// App-icon badge (round 4, C1). This module is the only place that writes it.
// -----------------------------------------------------------------------------
// The server owns the number: `GET /v1/notifications/me/unread-count` returns
// `badge`, and every push carries the same value, so the icon is right while
// the app is closed. While the app is open, every (re)fetch of the unread
// count goes through `fetchUnreadCountAndSyncBadge` and re-sets the icon:
//   - app start, signed in        → useAppBadgeSync (app/_layout.tsx)
//   - return to foreground        → useAppBadgeSync
//   - mark-read / mark-all-read   → app/notifications/index.tsx
//   - opening a thread            → app/threads/[id].tsx, after markThreadRead
//   - mark all threads as read    → app/(tabs)/messages/index.tsx, after
//                                   markAllThreadsRead (drops the thread half)
//     (both through afterThreadRead in ./notification-sync)
//   - a tapped push's read mark   → ./notification-sync
//   - the header bell's own poll  → useNotificationBell
// Sign-out (the button, a failed token refresh, account deletion: all of them
// end in `clearSession`) clears it to 0 through `onSessionStatusForBadge`.
//
// Nothing here throws. The badge is decoration: `setBadgeCountAsync` rejects
// or resolves `false` without the iOS badge permission, on web, and on Android
// launchers with no badge support.
//
// Android: a numeric count is launcher-dependent (Samsung and a few others
// show one; Pixel and most AOSP launchers show only a dot, and only while a
// notification of ours is in the shade, whatever number is set here). Dots
// are per channel and on by default; push-registration.ts states
// `showBadge: true` on the channels the server delivers through.
//
// expo-notifications is required lazily for the reason push-registration.ts
// gives: importing it at module load throws inside Expo Go (SDK 53+).
// =============================================================================

type NotificationsModule = typeof import('expo-notifications');

const BADGE_CLEARED = 0;

function loadNotifications(): NotificationsModule | null {
  // An undetectable runtime is treated as Expo Go, as in push-registration.ts.
  const env = Constants.executionEnvironment;
  if (env === 'storeClient' || env == null) return null;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('expo-notifications') as NotificationsModule;
  } catch {
    return null;
  }
}

/** A whole number ≥ 0, whatever came in. Anything unusable is 0. */
export function sanitizeBadgeCount(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return BADGE_CLEARED;
  return Math.max(BADGE_CLEARED, Math.floor(value));
}

/**
 * The number for the icon.
 *
 * `badge` is the server's count of what the user hasn't seen (unread bell
 * notifications + unread message threads, de-duplicated there).
 *
 * An old server sends no `badge`. The fallback is then `unreadCount` alone,
 * the unread bell rows. The messages unread total (`/threads/me/unread-count`)
 * is deliberately NOT added: every received message also creates a bell row
 * (`MessageReceived`), so messages are already inside `unreadCount` and adding
 * the thread total would count them twice.
 */
export function resolveBadgeCount(result: UnreadCountResult): number {
  const badge: unknown = result.badge;
  if (typeof badge === 'number' && Number.isFinite(badge)) return sanitizeBadgeCount(badge);
  return sanitizeBadgeCount(result.unreadCount);
}

async function setBadge(count: number): Promise<void> {
  try {
    await loadNotifications()?.setBadgeCountAsync(sanitizeBadgeCount(count));
  } catch {
    // Unsupported launcher, web, no permission, no native module: no badge.
  }
}

/**
 * Bumped by every sync and every clear. A fetch may only write the badge if
 * nothing newer started while it was in flight, so a slow response can't
 * overwrite a fresher one or bring the count back after sign-out.
 */
let latestWrite = 0;

/**
 * The unread-count fetch every caller should use: it returns the result
 * unchanged (fetch errors reach the caller) and sets the icon badge on the
 * way. Setting the badge never fails the call.
 */
export async function fetchUnreadCountAndSyncBadge(): Promise<UnreadCountResult> {
  const write = ++latestWrite;
  const result = await getUnreadNotificationCount();
  if (write === latestWrite && getAccessToken() !== null) {
    await setBadge(resolveBadgeCount(result));
  }
  return result;
}

/** Refetch the unread count and set the badge. Signed-in only; never throws. */
export async function syncAppBadge(): Promise<void> {
  if (getAccessToken() === null) return;
  try {
    await fetchUnreadCountAndSyncBadge();
  } catch {
    // Offline or a server error: the badge keeps its last value.
  }
}

/** Sign-out: the next person at this device must not see the old count. */
export async function clearAppBadge(): Promise<void> {
  ++latestWrite;
  await setBadge(BADGE_CLEARED);
}

/**
 * What a session change means for the badge: signed in → sync (this is the
 * app-start sync), signed out → clear, still loading → leave it alone.
 */
export function onSessionStatusForBadge(status: SessionState['status']): void {
  if (status === 'signed-in') void syncAppBadge();
  else if (status === 'signed-out') void clearAppBadge();
}
