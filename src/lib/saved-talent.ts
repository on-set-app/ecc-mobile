import type { SavedTalentItem, SavedTalentPage } from '../shared/dto/talent';
import { BOARD_SWIPE } from './project-board';

// =============================================================================
// Saved talent (talent profile phase, M4): pure list logic for
// app/saved-talent.tsx, the producer's bookmarked talent.
// -----------------------------------------------------------------------------
// The server sends the list newest save first, a cursor page at a time, and
// already leaves out talent who blocked the producer, hidden and deleted
// profiles. This module only keeps the client's copy straight:
//
// - Pages append, deduped by talent id (a save made between two page reads
//   shifts the cursor window, so a row can arrive twice).
// - Removing is optimistic: the row is hidden at once and kept in `items`
//   until the DELETE answers, so a failed DELETE puts it back exactly where
//   it was. A success drops it for good.
// - Undo re-saves (POST is idempotent, and unlike a closed role a talent can
//   be saved again), so it puts the row back where it was and the screen
//   sends the POST; a failed POST takes it out again.
// =============================================================================

export interface SavedTalentState {
  /** Every row the screen holds, hidden ones included, in server order. */
  readonly items: readonly SavedTalentItem[];
  readonly nextCursor: string | null;
  /** Rows whose DELETE is in flight: not shown, not yet gone. */
  readonly hidden: ReadonlySet<string>;
}

/** A removed row and where it stood, so Undo can put it back in place. */
export interface SavedTalentRemoval {
  readonly item: SavedTalentItem;
  readonly index: number;
}

export type SavedTalentAction =
  /** A fresh first page (load, refresh, focus). Hidden rows stay hidden. */
  | { readonly type: 'firstPage'; readonly page: SavedTalentPage }
  /** The page after `cursor`; dropped if the list moved on meanwhile. */
  | { readonly type: 'nextPage'; readonly cursor: string; readonly page: SavedTalentPage }
  /** Optimistic remove: hide the row while its DELETE runs. */
  | { readonly type: 'hide'; readonly id: string }
  /** The DELETE succeeded: the row leaves the list. */
  | { readonly type: 'removed'; readonly id: string }
  /** The DELETE failed: show the row again where it was. */
  | { readonly type: 'unhide'; readonly id: string }
  /** Undo: put a removed row back where it stood. */
  | { readonly type: 'restore'; readonly removal: SavedTalentRemoval };

const NO_IDS: ReadonlySet<string> = new Set();

export const EMPTY_SAVED_TALENT: SavedTalentState = { items: [], nextCursor: null, hidden: NO_IDS };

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
    case 'firstPage':
      return { ...state, items: appendSavedPage([], action.page.items), nextCursor: action.page.nextCursor };
    case 'nextPage':
      if (state.nextCursor !== action.cursor) return state;
      return {
        ...state,
        items: appendSavedPage(state.items, action.page.items),
        nextCursor: action.page.nextCursor,
      };
    case 'hide':
      if (!state.items.some((item) => item.id === action.id)) return state;
      return { ...state, hidden: withId(state.hidden, action.id) };
    case 'removed':
      return {
        ...state,
        items: state.items.filter((item) => item.id !== action.id),
        hidden: withoutId(state.hidden, action.id),
      };
    case 'unhide':
      return { ...state, hidden: withoutId(state.hidden, action.id) };
    case 'restore': {
      const { item, index } = action.removal;
      const hidden = withoutId(state.hidden, item.id);
      if (state.items.some((row) => row.id === item.id)) return { ...state, hidden };
      const at = Math.max(0, Math.min(index, state.items.length));
      return { ...state, items: [...state.items.slice(0, at), item, ...state.items.slice(at)], hidden };
    }
  }
}

/** The rows on screen: everything not waiting on a DELETE. */
export function visibleSavedTalent(state: SavedTalentState): SavedTalentItem[] {
  if (state.hidden.size === 0) return [...state.items];
  return state.items.filter((item) => !state.hidden.has(item.id));
}

/** The row and its place, read before it is hidden; null when it isn't listed. */
export function savedTalentRemoval(state: SavedTalentState, id: string): SavedTalentRemoval | null {
  const index = state.items.findIndex((item) => item.id === id);
  if (index < 0) return null;
  return { item: state.items[index], index };
}

// -----------------------------------------------------------------------------
// Swipe to remove
// -----------------------------------------------------------------------------
// One action, so one direction: the row slides toward its start edge (left in
// English, right in Arabic), the way iOS reveals a row's trailing delete.
// The drag thresholds are the project board's (BOARD_SWIPE), so every swipe
// row in the app takes the same distance.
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
