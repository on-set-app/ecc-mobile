import { getSessionStatus, getSessionUserId, subscribeSession } from '../store/session';

import { syncAppBadge } from './app-badge';
import { markNotificationAsRead } from './notification-client';
import { notifyNotificationsChanged } from './notification-events';

// =============================================================================
// Keeping the bell in step with read marks made away from it.
// -----------------------------------------------------------------------------
// 1. A tapped push. The push's `data` carries `notificationId`, the id of the
//    bell row it was sent with (the same id GET /notifications/me lists). The
//    tap routes at once (push-tap-handler.ts); the row is marked read behind
//    it, then the bell, any list on screen and the app badge read again. A
//    push without the id (an older server, an older push) does nothing here.
//    - Once per tap: on a cold start the same response can arrive through
//      getLastNotificationResponseAsync and through the listener, so a tap is
//      remembered by its request id and by its notificationId.
//    - Cold start: the session may still be loading when the tap is handled.
//      The mark then waits for it: sent once when it loads signed in, dropped
//      when it loads signed out. A mark waiting for one user is never sent
//      for another.
//    - A failed mark is quiet: the list shows the server's word on its next
//      read.
// 2. A chat read. The server marks a chat's own notifications read when the
//    chat is read, so after markThreadRead (or Mark all as read on Messages)
//    the bell, the list and the badge read again: `afterThreadRead`.
// =============================================================================

/** The bell row id a push names, or null when it names none. */
export function notificationIdFromPush(data: unknown): string | null {
  if (typeof data !== 'object' || data === null) return null;
  const id: unknown = (data as { notificationId?: unknown }).notificationId;
  if (typeof id !== 'string') return null;
  const trimmed = id.trim();
  return trimmed.length > 0 ? trimmed : null;
}

/** The parts of a push tap this reads. */
export interface PushTap {
  notification: { request: { identifier?: string; content: { data?: unknown } } };
}

export interface PushTapReaderDeps {
  /** POST the read mark. */
  markRead: (id: string) => Promise<unknown>;
  /** The session as it is now. */
  getSession: () => { status: 'loading' | 'signed-out' | 'signed-in'; userId: string | null };
  /** Listen for session changes. Returns the unsubscribe. */
  subscribeSession: (listener: () => void) => () => void;
  /** The server took the mark. */
  onMarked: (id: string) => void;
}

export interface PushTapReader {
  /** Mark the tapped push's bell row read, at most once. Never throws. */
  handle: (tap: PushTap) => void;
}

interface Waiting {
  id: string;
  keys: string[];
}

export function createPushTapReader(deps: PushTapReaderDeps): PushTapReader {
  const seen = new Set<string>();
  let waiting: Waiting[] = [];
  let unsubscribe: (() => void) | null = null;

  const send = (id: string, userId: string | null) => {
    // The session moved on between the check and now: not this user's mark.
    if (deps.getSession().userId !== userId) return;
    let marking: Promise<unknown>;
    try {
      marking = deps.markRead(id);
    } catch (err) {
      marking = Promise.reject(err);
    }
    marking.then(
      () => {
        try {
          deps.onMarked(id);
        } catch {
          // Refreshing the bell is best-effort.
        }
      },
      () => undefined,
    );
  };

  const stopWaiting = () => {
    unsubscribe?.();
    unsubscribe = null;
  };

  const drain = () => {
    const session = deps.getSession();
    if (session.status === 'loading') return;
    const ready = waiting;
    waiting = [];
    stopWaiting();
    if (session.status === 'signed-in' && session.userId !== null) {
      for (const item of ready) send(item.id, session.userId);
    } else {
      // Signed out: the mark is dropped, and a later tap on it may try again.
      for (const item of ready) for (const key of item.keys) seen.delete(key);
    }
  };

  const handle = (tap: PushTap) => {
    try {
      const request = tap.notification.request;
      const id = notificationIdFromPush(request.content.data);
      if (id === null) return;
      const keys = [`row:${id}`];
      if (typeof request.identifier === 'string' && request.identifier.length > 0) {
        keys.push(`request:${request.identifier}`);
      }
      if (keys.some((key) => seen.has(key))) return;
      for (const key of keys) seen.add(key);

      const session = deps.getSession();
      if (session.status === 'signed-in' && session.userId !== null) {
        send(id, session.userId);
        return;
      }
      if (session.status === 'signed-out') {
        for (const key of keys) seen.delete(key);
        return;
      }
      waiting.push({ id, keys });
      if (unsubscribe === null) unsubscribe = deps.subscribeSession(drain);
    } catch {
      // Push handling is best-effort.
    }
  };

  return { handle };
}

/** The bell, any list on screen and the app badge read again. */
export function refreshNotificationViews(): void {
  notifyNotificationsChanged();
  void syncAppBadge();
}

/**
 * After a chat is read (opened, or Mark all as read on Messages): the server
 * has marked that chat's notifications read too, so the bell catches up.
 */
export function afterThreadRead(): void {
  refreshNotificationViews();
}

/** The app's one push-tap reader. */
export const pushTapReader: PushTapReader = createPushTapReader({
  markRead: (id) => markNotificationAsRead(id),
  getSession: () => ({ status: getSessionStatus(), userId: getSessionUserId() }),
  subscribeSession,
  onMarked: () => refreshNotificationViews(),
});
