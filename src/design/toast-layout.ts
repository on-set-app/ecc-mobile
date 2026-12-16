// =============================================================================
// Toast queue and placement rules (production round 4, workstream F).
// -----------------------------------------------------------------------------
// Toasts are for results only — Saved, Undo, a network failure — never for a
// field the user can fix (that is said under the field). Two rules here:
//   - one error toast at a time: a new error replaces the one on screen
//     instead of stacking over it;
//   - the host sits above whatever bottom button bar the focused screen has,
//     so a toast can never cover the primary action.
// Pure, so the provider stays a thin view over it.
// =============================================================================

export interface QueuedToast {
  readonly id: string;
  readonly severity: 'error' | 'warning' | 'info' | 'success';
}

/**
 * The queue after `incoming` is added: newest first, any toast with the same
 * id replaced, any other error dropped when the newcomer is an error, and the
 * oldest beyond `cap` evicted. Returns the new queue and what was dropped
 * (their timers need clearing).
 */
export function enqueueToast<T extends QueuedToast>(
  queue: readonly T[],
  incoming: T,
  cap: number,
): { queue: T[]; dropped: T[] } {
  const dropped: T[] = [];
  const kept = queue.filter((toast) => {
    const replaced =
      toast.id === incoming.id ||
      (incoming.severity === 'error' && toast.severity === 'error');
    if (replaced && toast.id !== incoming.id) dropped.push(toast);
    return !replaced;
  });
  const next = [incoming, ...kept];
  if (next.length > cap) dropped.push(...next.slice(cap));
  return { queue: next.slice(0, cap), dropped };
}

/** Gap between the toast host and whatever it sits on. */
export const TOAST_HOST_GAP = 16;

interface HostBottomInput {
  /** Keyboard height, 0 when hidden. */
  readonly keyboard: number;
  /** The bottom safe-area inset. */
  readonly safeBottom: number;
  /**
   * Height of the focused screen's bottom button bar, 0 for none, as it is
   * laid out now: with its safe-area padding while the keyboard is down,
   * without it while the keyboard is up (BottomBar drops the inset then).
   */
  readonly bottomBar: number;
}

/**
 * Distance from the window bottom to the toast host. With the keyboard up,
 * a bar rides on top of it (the screen's keyboard avoider lifts it), so the
 * toast clears both. On a screen with no avoider the bar hides behind the
 * keyboard and the toast floats a bar's height higher than it needs to:
 * too high is harmless, covering the primary action is not.
 */
export function toastHostBottom({ keyboard, safeBottom, bottomBar }: HostBottomInput): number {
  if (keyboard > 0) {
    return keyboard + bottomBar + TOAST_HOST_GAP;
  }
  return Math.max(safeBottom, bottomBar) + TOAST_HOST_GAP;
}
