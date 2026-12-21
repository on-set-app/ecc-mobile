import {
  SAVED_TALENT_MAX,
  SAVED_TALENT_PAGE_MAX,
  type SavedTalentRow,
  type SavedTalentResult,
  type SavedTalentQuery,
} from '../shared/dto/talent';
import type { DeferredCommitScheduler } from './deferred-commit';
import { BOARD_SWIPE } from './swipe';

// =============================================================================
// Saved talent (talent profile phase, M4): pure list logic for
// app/saved-talent.tsx, the producer's bookmarked talent.
// -----------------------------------------------------------------------------
// The server sends the list newest save first, a cursor page at a time, and
// already leaves out talent who blocked the producer, hidden and deleted
// profiles. Two pieces keep the client's copy straight:
//
// The list (savedTalentReducer, one per screen mount)
// - Every reload replaces the list. Pull to refresh reads page one again;
//   a focus reload reads as many rows as are loaded, in the largest pages
//   the server allows (fetchSavedTalentRows), so an unsave or a new save
//   made on a profile shows wherever the row is, and the scroll position
//   holds.
// - Reloads are numbered with a stamp from the removals store. An answer
//   older than one already applied is dropped, and so is a next page that
//   was asked for before the newest reload landed.
//
// The removals (createSavedTalentRemovals, one for the app)
// - The house delete-with-Undo (src/lib/deferred-commit.ts): a removed row
//   is hidden at once and its DELETE waits for the Undo window. Undo
//   cancels it; nothing is sent. A failed DELETE shows the row again.
// - It lives outside the screen so a screen opened again inside the window
//   sees the same hidden rows and hears Undo and the commit (subscribe /
//   getSnapshot, for useSyncExternalStore).
// - A row whose DELETE succeeded stays out of any list loaded by a reload
//   stamped before that moment (that answer may predate the DELETE); a
//   later reload is trusted, since the talent may have been saved again.
// =============================================================================

// -----------------------------------------------------------------------------
// The list
// -----------------------------------------------------------------------------

export interface SavedTalentState {
  /** Every row the screen holds, hidden ones included, in server order. */
  readonly items: readonly SavedTalentRow[];
  readonly nextCursor: string | null;
  /** Stamp of the reload the list came from; 0 before the first. */
  readonly reload: number;
  /** Next pages in a row that added nothing (stops an endless auto-load). */
  readonly emptyPagesInRow: number;
}

export type SavedTalentAction =
  /** A reload's rows, replacing the list. Dropped when older than the list. */
  | { readonly type: 'reloaded'; readonly seq: number; readonly page: SavedTalentResult }
  /**
   * The page after `cursor`, asked for while the list came from reload
   * `reload`. Dropped if a reload landed since or the cursor moved on.
   */
  | {
      readonly type: 'nextPage';
      readonly reload: number;
      readonly cursor: string;
      readonly page: SavedTalentResult;
    }
  /** A removed row came back (Undo, a failed DELETE) and isn't listed. */
  | { readonly type: 'restore'; readonly item: SavedTalentRow };

export const EMPTY_SAVED_TALENT: SavedTalentState = {
  items: [],
  nextCursor: null,
  reload: 0,
  emptyPagesInRow: 0,
};

/** Append a page, keeping the first copy of any talent already listed. */
export function appendSavedPage(
  items: readonly SavedTalentRow[],
  page: readonly SavedTalentRow[],
): SavedTalentRow[] {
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
 * Put a returning row back in save order (newest first) when its place is
 * inside the loaded rows; past them it arrives with its page.
 */
function withRestored(state: SavedTalentState, item: SavedTalentRow): SavedTalentState {
  if (state.items.some((row) => row.id === item.id)) return state;
  const at = state.items.findIndex((row) => row.savedAt < item.savedAt);
  if (at < 0) {
    if (state.nextCursor !== null) return state;
    return { ...state, items: [...state.items, item] };
  }
  return { ...state, items: [...state.items.slice(0, at), item, ...state.items.slice(at)] };
}

export function savedTalentReducer(
  state: SavedTalentState,
  action: SavedTalentAction,
): SavedTalentState {
  switch (action.type) {
    case 'reloaded':
      if (action.seq <= state.reload) return state;
      return {
        items: appendSavedPage([], action.page.items),
        nextCursor: action.page.nextCursor,
        reload: action.seq,
        emptyPagesInRow: 0,
      };
    case 'nextPage': {
      if (action.reload !== state.reload || action.cursor !== state.nextCursor) return state;
      const items = appendSavedPage(state.items, action.page.items);
      return {
        ...state,
        items,
        nextCursor: action.page.nextCursor,
        emptyPagesInRow: items.length === state.items.length ? state.emptyPagesInRow + 1 : 0,
      };
    }
    case 'restore':
      return withRestored(state, action.item);
  }
}

/**
 * Read at least `target` rows from the top in the largest pages allowed,
 * one after another, stopping when the list runs out. Bounded by the save
 * cap, so a server that kept answering with a cursor can't loop it.
 */
export async function fetchSavedTalentRows(
  list: (query: Partial<SavedTalentQuery>) => Promise<SavedTalentResult>,
  target: number,
): Promise<SavedTalentResult> {
  const maxPages = Math.ceil(SAVED_TALENT_MAX / SAVED_TALENT_PAGE_MAX) + 1;
  let items: SavedTalentRow[] = [];
  let cursor: string | null = null;
  for (let n = 0; n < maxPages; n++) {
    const page: SavedTalentResult = await list(
      cursor === null ? { limit: SAVED_TALENT_PAGE_MAX } : { cursor, limit: SAVED_TALENT_PAGE_MAX },
    );
    items = appendSavedPage(items, page.items);
    cursor = page.nextCursor;
    if (cursor === null || items.length >= target) break;
  }
  return { items, nextCursor: cursor };
}

/** Next pages in a row that may add nothing before the auto-load stops. */
export const MAX_EMPTY_AUTO_PAGES = 3;

export interface SavedTalentPaging {
  readonly visibleCount: number;
  readonly nextCursor: string | null;
  readonly loadingMore: boolean;
  /** The last next page failed. */
  readonly failed: boolean;
  readonly emptyPagesInRow: number;
}

/** Nothing on screen but more pages left: read the next one by itself. */
export function shouldAutoLoadMore(p: SavedTalentPaging): boolean {
  return (
    p.visibleCount === 0 &&
    p.nextCursor !== null &&
    !p.loadingMore &&
    !p.failed &&
    p.emptyPagesInRow < MAX_EMPTY_AUTO_PAGES
  );
}

export type SavedTalentFooter = 'none' | 'spinner' | 'retry';

/**
 * Under the rows: a spinner while a page loads or is about to; Try again
 * after a failed page, or when empty pages kept coming with nothing to show.
 */
export function savedTalentFooter(p: SavedTalentPaging): SavedTalentFooter {
  if (p.loadingMore) return 'spinner';
  if (p.failed) return 'retry';
  if (p.visibleCount === 0 && p.nextCursor !== null) {
    return shouldAutoLoadMore(p) ? 'spinner' : 'retry';
  }
  return 'none';
}

/** "No saved talent yet" only when nothing shows and nothing is left to read. */
export function showsEmptyState(visibleCount: number, nextCursor: string | null): boolean {
  return visibleCount === 0 && nextCursor === null;
}

// -----------------------------------------------------------------------------
// The removals
// -----------------------------------------------------------------------------

export interface SavedTalentRemovalsSnapshot {
  /** Talent whose Undo window is open or whose DELETE is in flight. */
  readonly hidden: ReadonlySet<string>;
  /** Talent whose DELETE succeeded, with the newest reload stamp issued then. */
  readonly gone: ReadonlyMap<string, number>;
}

export interface SavedTalentRemovals {
  /** A new reload stamp, higher than every one before. */
  stamp: () => number;
  /**
   * Hide the row and schedule its DELETE; `onUnsaveFailed` hears a DELETE
   * that failed (the row is back by then). False when it is already on its
   * way out.
   */
  remove: (item: SavedTalentRow, onUnsaveFailed: (err: unknown) => void) => boolean;
  /** Cancel a scheduled DELETE and show the row again. False when it was too late. */
  undo: (id: string) => boolean;
  subscribe: (listener: () => void) => () => void;
  getSnapshot: () => SavedTalentRemovalsSnapshot;
  /** Hears every row that comes back, so a list that no longer holds it can put it back. */
  onRestore: (listener: (item: SavedTalentRow) => void) => () => void;
}

/** The deferred-commit key for one talent's unsave. */
export function savedTalentUndoKey(id: string): string {
  return `saved-talent-${id}`;
}

/**
 * One remove per talent at a time (a second swipe or menu tap is ignored);
 * Undo cancels the scheduled DELETE without sending anything, so a remove
 * after an Undo starts a fresh window and requests can't cross.
 */
export function createSavedTalentRemovals(deps: {
  scheduler: DeferredCommitScheduler;
  delayMs: number;
  unsave: (id: string) => Promise<unknown>;
}): SavedTalentRemovals {
  let stamps = 0;
  const outgoing = new Map<string, SavedTalentRow>();
  const gone = new Map<string, number>();
  let snapshot: SavedTalentRemovalsSnapshot = { hidden: new Set(), gone: new Map() };
  const listeners = new Set<() => void>();
  const restoreListeners = new Set<(item: SavedTalentRow) => void>();

  const publish = () => {
    snapshot = { hidden: new Set(outgoing.keys()), gone: new Map(gone) };
    listeners.forEach((listener) => listener());
  };

  const bringBack = (item: SavedTalentRow) => {
    outgoing.delete(item.id);
    publish();
    restoreListeners.forEach((listener) => listener(item));
  };

  return {
    stamp: () => ++stamps,
    remove(item, onUnsaveFailed) {
      const { id } = item;
      if (outgoing.has(id)) return false;
      outgoing.set(id, item);
      gone.delete(id);
      publish();
      deps.scheduler.schedule(
        savedTalentUndoKey(id),
        () => {
          deps.unsave(id).then(
            () => {
              outgoing.delete(id);
              gone.set(id, stamps);
              publish();
            },
            (err: unknown) => {
              bringBack(item);
              onUnsaveFailed(err);
            },
          );
        },
        deps.delayMs,
      );
      return true;
    },
    undo(id) {
      const item = outgoing.get(id);
      if (!item || !deps.scheduler.cancel(savedTalentUndoKey(id))) return false;
      bringBack(item);
      return true;
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    getSnapshot: () => snapshot,
    onRestore(listener) {
      restoreListeners.add(listener);
      return () => {
        restoreListeners.delete(listener);
      };
    },
  };
}

/**
 * The rows on screen: not on their way out, and not deleted after the
 * reload this list came from.
 */
export function visibleSavedTalent(
  state: SavedTalentState,
  removals: SavedTalentRemovalsSnapshot,
): SavedTalentRow[] {
  return state.items.filter((item) => {
    if (removals.hidden.has(item.id)) return false;
    const goneAt = removals.gone.get(item.id);
    return goneAt === undefined || goneAt < state.reload;
  });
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
