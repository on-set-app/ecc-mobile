import type { SavedTalentItem, SavedTalentPage } from '../shared/dto/talent';
import type { DeferredCommitScheduler } from './deferred-commit';
import { BOARD_SWIPE } from './swipe';

// =============================================================================
// Saved talent (talent profile phase, M4): pure list logic for
// app/saved-talent.tsx, the producer's bookmarked talent.
// -----------------------------------------------------------------------------
// The server sends the list newest save first, a cursor page at a time, and
// already leaves out talent who blocked the producer, hidden and deleted
// profiles. This module keeps the client's copy straight:
//
// - Reloads (focus, pull to refresh) are numbered; an answer older than one
//   already applied is dropped. A reload's first page is merged into the
//   rows already loaded, so coming back to the screen doesn't cut a long
//   list back to page one (mergeFirstPage).
// - Pages append, deduped by talent id.
// - Removing is the house delete-with-Undo (src/lib/deferred-commit.ts):
//   the row is hidden at once and the DELETE waits for the Undo window.
//   Undo cancels it; nothing is sent. The row stays in `items` while
//   hidden, so a failed DELETE shows it again exactly where it was, and a
//   reload can't bring a hidden row back.
// =============================================================================

export interface SavedTalentState {
  /** Every row the screen holds, hidden ones included, in server order. */
  readonly items: readonly SavedTalentItem[];
  readonly nextCursor: string | null;
  /** Rows waiting on their Undo window or their DELETE: not shown, not yet gone. */
  readonly hidden: ReadonlySet<string>;
  /**
   * Rows whose DELETE succeeded, with the newest reload number issued at
   * that moment. A reload issued no later than that may still carry the row
   * (the server answered before the DELETE), so its answer leaves it out.
   */
  readonly gone: ReadonlyMap<string, number>;
  /** The newest reload number issued. */
  readonly issuedReload: number;
  /** The newest reload number applied; older answers are dropped. */
  readonly appliedReload: number;
}

export type SavedTalentAction =
  /** A reload was sent under this number. */
  | { readonly type: 'reloadStarted'; readonly seq: number }
  /** A reload's first page, merged into what is loaded. */
  | { readonly type: 'firstPage'; readonly seq: number; readonly page: SavedTalentPage }
  /** The page after `cursor`; dropped if the list moved on meanwhile. */
  | { readonly type: 'nextPage'; readonly cursor: string; readonly page: SavedTalentPage }
  /** Remove: hide the row while its Undo window and DELETE run. */
  | { readonly type: 'hide'; readonly id: string }
  /** Undo, or the DELETE failed: show the row again where it was. */
  | { readonly type: 'unhide'; readonly id: string }
  /** The DELETE succeeded: the row leaves the list. */
  | { readonly type: 'removed'; readonly id: string };

const NO_IDS: ReadonlySet<string> = new Set();
const NO_GONE: ReadonlyMap<string, number> = new Map();

export const EMPTY_SAVED_TALENT: SavedTalentState = {
  items: [],
  nextCursor: null,
  hidden: NO_IDS,
  gone: NO_GONE,
  issuedReload: 0,
  appliedReload: 0,
};

/** Append a page, keeping the first copy of any talent already listed. */
export function appendSavedPage(
  items: readonly SavedTalentItem[],
  page: readonly SavedTalentItem[],
): SavedTalentItem[] {
  const seen = new Set(items.map((item) => item.id));
  const next = [...items];
  for (const item of page) {
    if (seen.has(item.id)) continue;
    seen.add(item.id);
    next.push(item);
  }
  return next;
}

/**
 * A fresh first page over the rows already loaded. The page replaces every
 * loaded row up to (and including) its own last row, so a row that left the
 * list inside that range goes; the older rows after it, and the cursor that
 * continues past them, stay. When the page's last row isn't among the
 * loaded ones (or the page is the whole list) there is nothing to keep
 * past it, and the page starts the list again.
 */
export function mergeFirstPage(
  items: readonly SavedTalentItem[],
  nextCursor: string | null,
  page: SavedTalentPage,
): { items: SavedTalentItem[]; nextCursor: string | null } {
  const fresh = appendSavedPage([], page.items);
  const last = fresh[fresh.length - 1];
  if (page.nextCursor === null || !last) return { items: fresh, nextCursor: page.nextCursor };
  const at = items.findIndex((item) => item.id === last.id);
  if (at < 0) return { items: fresh, nextCursor: page.nextCursor };
  return { items: appendSavedPage(fresh, items.slice(at + 1)), nextCursor };
}

function withId(ids: ReadonlySet<string>, id: string): ReadonlySet<string> {
  if (ids.has(id)) return ids;
  const next = new Set(ids);
  next.add(id);
  return next;
}

function withoutId(ids: ReadonlySet<string>, id: string): ReadonlySet<string> {
  if (!ids.has(id)) return ids;
  const next = new Set(ids);
  next.delete(id);
  return next;
}

export function savedTalentReducer(
  state: SavedTalentState,
  action: SavedTalentAction,
): SavedTalentState {
  switch (action.type) {
    case 'reloadStarted':
      return { ...state, issuedReload: Math.max(state.issuedReload, action.seq) };
    case 'firstPage': {
      if (action.seq <= state.appliedReload) return state;
      // Rows deleted after this reload was sent may still be in its answer.
      const stillGone = new Map([...state.gone].filter(([, issued]) => issued >= action.seq));
      const page = { ...action.page, items: action.page.items.filter((item) => !stillGone.has(item.id)) };
      const merged = mergeFirstPage(state.items, state.nextCursor, page);
      return {
        ...state,
        ...merged,
        gone: stillGone.size === 0 ? NO_GONE : stillGone,
        appliedReload: action.seq,
        issuedReload: Math.max(state.issuedReload, action.seq),
      };
    }
    case 'nextPage':
      if (state.nextCursor !== action.cursor) return state;
      return {
        ...state,
        items: appendSavedPage(
          state.items,
          action.page.items.filter((item) => !state.gone.has(item.id)),
        ),
        nextCursor: action.page.nextCursor,
      };
    case 'hide':
      if (!state.items.some((item) => item.id === action.id)) return state;
      return { ...state, hidden: withId(state.hidden, action.id) };
    case 'unhide':
      return { ...state, hidden: withoutId(state.hidden, action.id) };
    case 'removed': {
      const gone = new Map(state.gone);
      gone.set(action.id, state.issuedReload);
      return {
        ...state,
        items: state.items.filter((item) => item.id !== action.id),
        hidden: withoutId(state.hidden, action.id),
        gone,
      };
    }
  }
}

/**
 * The rows on screen: everything not hidden here and not waiting on an Undo
 * window started elsewhere (this screen mounted again inside the window).
 */
export function visibleSavedTalent(
  state: SavedTalentState,
  isPending: (id: string) => boolean = () => false,
): SavedTalentItem[] {
  return state.items.filter((item) => !state.hidden.has(item.id) && !isPending(item.id));
}

/** Nothing on screen yet, but more pages to read: keep loading, don't say "empty". */
export function needsMoreToShow(visibleCount: number, nextCursor: string | null): boolean {
  return visibleCount === 0 && nextCursor !== null;
}

// -----------------------------------------------------------------------------
// Remove with Undo
// -----------------------------------------------------------------------------

/** The app-wide deferred-commit key for one talent's unsave. */
export function savedTalentUndoKey(id: string): string {
  return `saved-talent-${id}`;
}

export interface SavedTalentRemover {
  /**
   * Hide the row and schedule its DELETE; `onUnsaveFailed` hears a DELETE
   * that failed (the row is back by then). False when it is already on its
   * way out.
   */
  remove: (id: string, onUnsaveFailed: (err: unknown) => void) => boolean;
  /** Cancel a scheduled DELETE and show the row again. False when it was too late. */
  undo: (id: string) => boolean;
}

/**
 * The remove / Undo coordination, free of React. One remove per talent at a
 * time (a second swipe or menu tap is ignored, checked synchronously);
 * Undo cancels the scheduled DELETE without sending anything, so a remove
 * after an Undo simply starts a fresh window and requests can't cross.
 */
export function createSavedTalentRemover(deps: {
  scheduler: DeferredCommitScheduler;
  delayMs: number;
  unsave: (id: string) => Promise<unknown>;
  dispatch: (action: SavedTalentAction) => void;
}): SavedTalentRemover {
  /** Talent whose window is open or whose DELETE is in flight. */
  const outgoing = new Set<string>();
  return {
    remove(id, onUnsaveFailed) {
      const key = savedTalentUndoKey(id);
      if (outgoing.has(id) || deps.scheduler.isPending(key)) return false;
      outgoing.add(id);
      deps.dispatch({ type: 'hide', id });
      deps.scheduler.schedule(
        key,
        () => {
          deps.unsave(id).then(
            () => {
              outgoing.delete(id);
              deps.dispatch({ type: 'removed', id });
            },
            (err: unknown) => {
              outgoing.delete(id);
              deps.dispatch({ type: 'unhide', id });
              onUnsaveFailed(err);
            },
          );
        },
        deps.delayMs,
      );
      return true;
    },
    undo(id) {
      if (!deps.scheduler.cancel(savedTalentUndoKey(id))) return false;
      outgoing.delete(id);
      deps.dispatch({ type: 'unhide', id });
      return true;
    },
  };
}

// -----------------------------------------------------------------------------
// Swipe to remove
// -----------------------------------------------------------------------------
// One action, so one direction: the row slides toward its start edge (left in
// English, right in Arabic), the way iOS reveals a row's trailing delete.
// The drag thresholds are the shared ones (src/lib/swipe.ts).
// -----------------------------------------------------------------------------

/** How far the row follows the finger: toward its start edge only. */
export function unsaveSwipeOffset(dx: number, isRtl: boolean): number {
  return isRtl ? Math.max(0, dx) : Math.min(0, dx);
}

/** Whether a released drag removes the row. */
export function unsaveSwipeCommits(
  dx: number,
  isRtl: boolean,
  commitDistance: number = BOARD_SWIPE.COMMIT_DISTANCE,
): boolean {
  return Math.abs(unsaveSwipeOffset(dx, isRtl)) >= commitDistance;
}
