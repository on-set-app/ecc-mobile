// =============================================================================
// Deferred commit: the engine behind "Deleted · Undo".
// -----------------------------------------------------------------------------
// The screen hides the item at once and schedules the real request. Undo
// cancels it; the window closing (or the screen going away) commits it. If the
// app dies inside the window nothing was sent, so the item is still there:
// the failure mode is "not deleted", never "deleted with no way back".
//
// A producer's decision on an applicant (applicant-decision.ts) uses the
// same engine with the opposite failure mode: it must go through, so it is
// also committed at once when the app goes to the background.
//
// One app-wide scheduler (appDeferredCommits), not one per screen: Undo has to
// keep working after the screen that started the delete is gone (switching
// the Saved segment, closing the notes sheet), and a screen that mounts again
// inside the window must not show the item (isPending).
//
// Pure (timers only, no React) so it is tested in node.
// =============================================================================

/** How long the Undo toast stays up. ToastProvider uses it for action toasts. */
export const UNDO_WINDOW_MS = 6000;
/** The commit waits past the toast so a tap on Undo in its last instant still wins. */
export const UNDO_COMMIT_GRACE_MS = 1500;
export const UNDO_COMMIT_DELAY_MS = UNDO_WINDOW_MS + UNDO_COMMIT_GRACE_MS;

export interface DeferredCommitScheduler {
  /** Schedules `commit` under `key`, replacing (and first committing) an earlier one with the same key. */
  schedule: (key: string, commit: () => void, delayMs: number) => void;
  /** Cancels the pending commit for `key`. Returns false when nothing was pending. */
  cancel: (key: string) => boolean;
  /** Runs the pending commit for `key` now. Returns false when nothing was pending. */
  commitNow: (key: string) => boolean;
  /** Runs every pending commit now (sign-out). */
  flush: () => void;
  isPending: (key: string) => boolean;
  pendingKeys: () => string[];
}

export function createDeferredCommitScheduler(): DeferredCommitScheduler {
  const pending = new Map<string, { commit: () => void; timer: ReturnType<typeof setTimeout> }>();

  const run = (key: string) => {
    const entry = pending.get(key);
    if (!entry) return;
    clearTimeout(entry.timer);
    pending.delete(key);
    entry.commit();
  };

  return {
    schedule(key, commit, delayMs) {
      run(key);
      const timer = setTimeout(() => run(key), delayMs);
      pending.set(key, { commit, timer });
    },
    cancel(key) {
      const entry = pending.get(key);
      if (!entry) return false;
      clearTimeout(entry.timer);
      pending.delete(key);
      return true;
    },
    commitNow(key) {
      if (!pending.has(key)) return false;
      run(key);
      return true;
    },
    flush() {
      for (const key of [...pending.keys()]) run(key);
    },
    isPending: (key) => pending.has(key),
    pendingKeys: () => [...pending.keys()],
  };
}

/** The app's single scheduler for delete-with-Undo. */
export const appDeferredCommits: DeferredCommitScheduler = createDeferredCommitScheduler();

