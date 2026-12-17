// =============================================================================
// Sheet presentation — the confirm sheet's Modal lifecycle, as a pure state
// machine (ConfirmSheetProvider drives it; tested on its own).
// -----------------------------------------------------------------------------
// QA 2026-12-17: after the add-role sheet closed, the project page's back
// button and actions stopped answering. On a live call Add asked "send back
// to review?" through the app-root confirm sheet while the role builder (an
// iOS modal) was up. iOS refused to present it — the root view controller
// was already presenting the role builder — so `onShow` never came, and the
// Modal stayed `visible` in JS with nothing on screen to close it. A
// visible Modal's host view is screen-sized and sits in the app root above
// the navigation stack; with its content never presented it is an empty,
// transparent view that swallows every touch: the header's back button, the
// "…" menu, everything. Hiding it does not help on iOS either: RN keeps the
// host mounted until the native `onDismiss`, which a never-presented sheet
// never sends.
//
// So every iOS transition waits for its native event, and gives up after a
// while: a sheet that never showed, or never reported its dismissal, gets a
// fresh Modal (`generation` + 1, used as its React key), which unmounts the
// stuck host. Android's Modal is a Dialog window that always shows and has no
// `onDismiss`, so there it opens and closes at once, with no watchdog.
// =============================================================================

export type SheetPhase = 'closed' | 'presenting' | 'shown' | 'dismissing';

export interface SheetState {
  readonly phase: SheetPhase;
  /** The Modal's React key: bumped to throw away a stuck native host. */
  readonly generation: number;
}

export type SheetEvent =
  /** `show()` was called. */
  | 'show'
  /** The Modal's `onShow`: it is on screen. */
  | 'shown'
  /** Cancel, the scrim, back, or an action: it should go. */
  | 'hide'
  /** The Modal's `onDismiss` (iOS): it has left the screen. */
  | 'dismissed'
  /** The watchdog ran out (see sheetWatchdogMs). */
  | 'timeout';

export interface SheetMachineOptions {
  /** iOS: wait for `onShow` / `onDismiss`. Android: no such wait. */
  readonly waitsForNative: boolean;
}

/** How long a sheet may take to show or to leave before it counts as stuck. */
export const SHEET_WATCHDOG_MS = 2000;

export const initialSheetState: SheetState = { phase: 'closed', generation: 0 };

/**
 * When to run the action the user chose: `now` once the sheet reported
 * leaving; `nextFrame` after a sheet that never reported it was thrown
 * away — its view controller may still be animating out, and a sheet the
 * action shows at once would be refused; `no` otherwise.
 */
export type PendingRun = 'now' | 'nextFrame' | 'no';

export interface SheetTransition {
  readonly state: SheetState;
  /**
   * The sheet went away without the user: refused (never shown), or
   * dismissed by iOS itself. Drop its options and pending action, and tell
   * whoever asked (dropSheet).
   */
  readonly refused: boolean;
  readonly runPending: PendingRun;
}

const move = (state: SheetState, phase: SheetPhase): SheetTransition => ({
  state: { ...state, phase },
  refused: false,
  runPending: 'no',
});

export function nextSheetState(
  state: SheetState,
  event: SheetEvent,
  { waitsForNative }: SheetMachineOptions,
): SheetTransition {
  if (!waitsForNative) {
    if (event === 'show') return move(state, 'shown');
    if (event === 'hide') return move(state, 'closed');
    return move(state, state.phase);
  }
  switch (event) {
    case 'show':
      // Replacing what an open sheet says keeps it open.
      return move(state, state.phase === 'shown' ? 'shown' : 'presenting');
    case 'shown':
      return move(state, state.phase === 'presenting' ? 'shown' : state.phase);
    case 'hide':
      return move(state, state.phase === 'closed' ? 'closed' : 'dismissing');
    case 'dismissed':
      // A sheet that was leaving has left: run what the user chose.
      if (state.phase === 'dismissing') {
        return { state: { ...state, phase: 'closed' }, refused: false, runPending: 'now' };
      }
      // A shown sheet iOS took down itself (its presenter went away): closed,
      // and dropped, or it would stay "open" with nothing on screen.
      if (state.phase === 'shown') {
        return { state: { ...state, phase: 'closed' }, refused: true, runPending: 'no' };
      }
      // A late onDismiss — from a host thrown away, or from the sheet before
      // a quick re-show — must not close a sheet that is presenting: that
      // would stop its watchdog and could leave a refused host stuck again.
      return move(state, state.phase);
    case 'timeout': {
      const fresh = { phase: 'closed' as const, generation: state.generation + 1 };
      if (state.phase === 'presenting') return { state: fresh, refused: true, runPending: 'no' };
      if (state.phase === 'dismissing') return { state: fresh, refused: false, runPending: 'nextFrame' };
      return move(state, state.phase);
    }
  }
}

/**
 * Drop a sheet that went away without the user, then tell whoever asked.
 * In that order: an `onDismiss` that shows another sheet must not have it
 * cleared straight after.
 */
export function dropSheet<O extends { readonly onDismiss?: () => void }>(
  current: O | null,
  clear: () => void,
): void {
  const onDismiss = current?.onDismiss;
  clear();
  onDismiss?.();
}

/** The watchdog for a phase, or null when nothing is awaited. */
export function sheetWatchdogMs(phase: SheetPhase, { waitsForNative }: SheetMachineOptions): number | null {
  if (!waitsForNative) return null;
  return phase === 'presenting' || phase === 'dismissing' ? SHEET_WATCHDOG_MS : null;
}
