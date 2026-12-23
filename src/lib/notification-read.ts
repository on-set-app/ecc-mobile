// =============================================================================
// Opening a notification: the page first, the read mark after.
// -----------------------------------------------------------------------------
// A tap on an unread row used to wait for POST /notifications/:id/read before
// it opened anything, so a slow network held the talent on the list. Now the
// row's page opens at once; the list flips the row to read in its own state
// (the optimistic cache update) and the mark goes to the server in the
// background. A failed mark is quiet: no toast, the page stays open, and the
// row's unread dot comes back so the list tells the truth.
// =============================================================================

/** The part of the notifications list a read mark changes. */
export interface ReadList<T extends { id: string; readAt: string | null }> {
  items: T[];
  unreadCount: number;
}

/** The row marked read at `stamp`, one fewer unread. Unchanged when it is not unread. */
export function markReadInList<T extends { id: string; readAt: string | null }>(
  list: ReadList<T>,
  id: string,
  stamp: string,
): ReadList<T> {
  if (!list.items.some((row) => row.id === id && row.readAt === null)) return list;
  return {
    items: list.items.map((row) => (row.id === id ? { ...row, readAt: stamp } : row)),
    unreadCount: Math.max(0, list.unreadCount - 1),
  };
}

/**
 * Undo `markReadInList` after the server refused it. Only a row still
 * carrying this tap's own stamp goes back to unread: a refresh that landed
 * meanwhile has the server's word, and that wins.
 */
export function revertReadInList<T extends { id: string; readAt: string | null }>(
  list: ReadList<T>,
  id: string,
  stamp: string,
): ReadList<T> {
  if (!list.items.some((row) => row.id === id && row.readAt === stamp)) return list;
  return {
    items: list.items.map((row) => (row.id === id ? { ...row, readAt: null } : row)),
    unreadCount: list.unreadCount + 1,
  };
}

export interface OpenNotificationSteps {
  /** Where the row leads; null when it leads nowhere. */
  route: string | null;
  /** True while the row is unread and no mark for it is already on its way. */
  needsMark: boolean;
  navigate: (route: string) => void;
  /** Flip the row to read in the list, at once. */
  markLocally: () => void;
  /** POST the read mark. */
  markOnServer: () => Promise<unknown>;
  /** The server took the mark (re-sync the app badge). */
  onMarked: () => void;
  /** The server refused it: put the row back, quietly. */
  onMarkFailed: () => void;
}

/**
 * Open the row's page and mark it read without waiting. Navigation never
 * waits on, or fails with, the read mark. The returned promise settles when
 * the background mark does, and never rejects.
 */
export function openNotification(steps: OpenNotificationSteps): Promise<void> {
  if (steps.needsMark) steps.markLocally();
  if (steps.route !== null) steps.navigate(steps.route);
  if (!steps.needsMark) return Promise.resolve();
  let marking: Promise<unknown>;
  try {
    marking = steps.markOnServer();
  } catch (err) {
    marking = Promise.reject(err);
  }
  return marking.then(
    () => steps.onMarked(),
    () => steps.onMarkFailed(),
  );
}
