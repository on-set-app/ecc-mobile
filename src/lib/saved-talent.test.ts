import {
  SAVED_TALENT_PAGE_MAX,
  type SavedTalentRow,
  type SavedTalentResult,
  type SavedTalentQuery,
} from '../shared/dto/talent';
import { createDeferredCommitScheduler } from './deferred-commit';
import {
  EMPTY_SAVED_TALENT,
  MAX_EMPTY_AUTO_PAGES,
  appendSavedPage,
  createSavedTalentRemovals,
  fetchSavedTalentRows,
  savedTalentFooter,
  savedTalentReducer,
  savedTalentUndoKey,
  shouldAutoLoadMore,
  showsEmptyState,
  unsaveSwipeCommits,
  unsaveSwipeOffset,
  visibleSavedTalent,
  type SavedTalentAction,
  type SavedTalentPaging,
  type SavedTalentRemovalsSnapshot,
  type SavedTalentState,
} from './saved-talent';
import { BOARD_SWIPE } from './swipe';

function row(id: string, savedAt = '2026-12-19T10:00:00.000Z'): SavedTalentRow {
  return {
    id,
    displayName: `Talent ${id}`,
    primaryPhotoUrl: null,
    categories: ['ACTOR'],
    ageBucket: '25-34',
    governorate: 'Cairo',
    city: null,
    heightCm: 170,
    lastActiveBucket: 'today',
    verified: false,
    ratingAvg: null,
    ratingCount: 0,
    savedAt,
  };
}

function page(ids: string[], nextCursor: string | null = null): SavedTalentResult {
  return { items: ids.map((id) => row(id)), nextCursor };
}

/** Rows "r1".."rN", newest first (savedAt counts down). */
function rows(n: number, prefix = 'r'): SavedTalentRow[] {
  return Array.from({ length: n }, (_, i) =>
    row(`${prefix}${i + 1}`, new Date(Date.UTC(2026, 11, 19) - i * 60_000).toISOString()),
  );
}

function run(state: SavedTalentState, ...actions: SavedTalentAction[]): SavedTalentState {
  return actions.reduce(savedTalentReducer, state);
}

const NONE: SavedTalentRemovalsSnapshot = { hidden: new Set(), gone: new Map() };
const ids = (items: readonly SavedTalentRow[]) => items.map((item) => item.id);

/** A fake GET /producers/me/saved-talent over a fixed list, cursor = next index. */
function fakeServer(all: SavedTalentRow[]) {
  const calls: Partial<SavedTalentQuery>[] = [];
  const list = (query: Partial<SavedTalentQuery>): Promise<SavedTalentResult> => {
    calls.push(query);
    const start = query.cursor ? Number(query.cursor) : 0;
    const end = start + (query.limit ?? 20);
    return Promise.resolve({
      items: all.slice(start, end),
      nextCursor: end < all.length ? String(end) : null,
    });
  };
  return { list, calls };
}

describe('appendSavedPage', () => {
  it('appends in server order, keeping the first copy of a repeat', () => {
    const first = row('b');
    const merged = appendSavedPage([row('a'), first], [row('b', '2026-12-18T10:00:00.000Z'), row('c'), row('c')]);
    expect(ids(merged)).toEqual(['a', 'b', 'c']);
    expect(merged[1]).toBe(first);
  });
});

describe('savedTalentReducer', () => {
  it('a reload replaces the list and its cursor', () => {
    const state = run(
      EMPTY_SAVED_TALENT,
      { type: 'reloaded', seq: 1, page: page(['a', 'b'], 'c1') },
      { type: 'nextPage', reload: 1, cursor: 'c1', page: page(['c'], 'c2') },
      { type: 'reloaded', seq: 2, page: page(['a', 'a', 'b'], 'c1') },
    );
    expect(ids(state.items)).toEqual(['a', 'b']);
    expect(state.nextCursor).toBe('c1');
  });

  it('ignores a stale reload answer that lands after a newer one', () => {
    const state = run(
      EMPTY_SAVED_TALENT,
      { type: 'reloaded', seq: 2, page: page(['new']) },
      { type: 'reloaded', seq: 1, page: page(['old']) },
    );
    expect(ids(state.items)).toEqual(['new']);
  });

  it('appends the next page for the current reload and cursor, deduped', () => {
    const state = run(
      EMPTY_SAVED_TALENT,
      { type: 'reloaded', seq: 1, page: page(['a', 'b'], 'c1') },
      { type: 'nextPage', reload: 1, cursor: 'c1', page: page(['b', 'c'], 'c2') },
    );
    expect(ids(state.items)).toEqual(['a', 'b', 'c']);
    expect(state.nextCursor).toBe('c2');
  });

  it('drops a next page still in flight when a reload lands, even on the same cursor', () => {
    const before = run(
      EMPTY_SAVED_TALENT,
      { type: 'reloaded', seq: 1, page: page(['a'], 'c1') },
      { type: 'reloaded', seq: 2, page: page(['a'], 'c1') },
    );
    expect(run(before, { type: 'nextPage', reload: 1, cursor: 'c1', page: page(['b'], 'c2') })).toBe(before);
  });

  it('drops a next page whose cursor moved on', () => {
    const before = run(EMPTY_SAVED_TALENT, { type: 'reloaded', seq: 1, page: page(['a'], 'c1') });
    expect(run(before, { type: 'nextPage', reload: 1, cursor: 'c0', page: page(['b']) })).toBe(before);
  });

  it('counts next pages in a row that add nothing, and resets on one that does', () => {
    let state = run(EMPTY_SAVED_TALENT, { type: 'reloaded', seq: 1, page: page(['a'], 'c1') });
    state = run(state, { type: 'nextPage', reload: 1, cursor: 'c1', page: page([], 'c2') });
    state = run(state, { type: 'nextPage', reload: 1, cursor: 'c2', page: page(['a'], 'c3') });
    expect(state.emptyPagesInRow).toBe(2);
    state = run(state, { type: 'nextPage', reload: 1, cursor: 'c3', page: page(['b'], 'c4') });
    expect(state.emptyPagesInRow).toBe(0);
  });

  describe('restore', () => {
    const all = rows(5);
    const loaded = run(EMPTY_SAVED_TALENT, {
      type: 'reloaded',
      seq: 1,
      page: { items: [all[0], all[1], all[3]], nextCursor: 'c3' },
    });

    it('puts a returning row back in save order inside the loaded rows', () => {
      expect(ids(run(loaded, { type: 'restore', item: all[2] }).items)).toEqual(['r1', 'r2', 'r3', 'r4']);
    });

    it('leaves a row older than every loaded one to its page', () => {
      expect(run(loaded, { type: 'restore', item: all[4] })).toBe(loaded);
    });

    it('appends an older row when the whole list is loaded', () => {
      const whole = run(EMPTY_SAVED_TALENT, { type: 'reloaded', seq: 1, page: { items: [all[0]], nextCursor: null } });
      expect(ids(run(whole, { type: 'restore', item: all[4] }).items)).toEqual(['r1', 'r5']);
    });

    it('does not duplicate a row already listed', () => {
      expect(run(loaded, { type: 'restore', item: all[1] })).toBe(loaded);
    });
  });
});

describe('fetchSavedTalentRows (focus reload)', () => {
  it('reads at least as many rows as are loaded, in the largest pages, one after another', async () => {
    const server = fakeServer(rows(130));
    const result = await fetchSavedTalentRows(server.list, 75);
    expect(server.calls).toEqual([
      { limit: SAVED_TALENT_PAGE_MAX },
      { cursor: '50', limit: SAVED_TALENT_PAGE_MAX },
    ]);
    expect(result.items).toHaveLength(100);
    expect(result.nextCursor).toBe('100');
  });

  it('stops when the list runs out', async () => {
    const server = fakeServer(rows(30));
    const result = await fetchSavedTalentRows(server.list, 75);
    expect(result.items).toHaveLength(30);
    expect(result.nextCursor).toBeNull();
    expect(server.calls).toHaveLength(1);
  });

  it('a row unsaved elsewhere past page one is gone after the focus reload', async () => {
    const all = rows(60);
    let state = run(EMPTY_SAVED_TALENT, { type: 'reloaded', seq: 1, page: { items: all.slice(0, 50), nextCursor: '50' } });
    state = run(state, { type: 'nextPage', reload: 1, cursor: '50', page: { items: all.slice(50), nextCursor: null } });
    const server = fakeServer(all.filter((item) => item.id !== 'r45'));
    const fresh = await fetchSavedTalentRows(server.list, state.items.length);
    state = run(state, { type: 'reloaded', seq: 2, page: fresh });
    expect(ids(state.items)).not.toContain('r45');
    expect(state.items).toHaveLength(59);
  });

  it('a row saved again elsewhere moves to the top, once', async () => {
    const all = rows(30);
    let state = run(EMPTY_SAVED_TALENT, { type: 'reloaded', seq: 1, page: { items: all, nextCursor: null } });
    const resaved = { ...all[24], savedAt: '2026-12-20T00:00:00.000Z' };
    const server = fakeServer([resaved, ...all.filter((item) => item.id !== resaved.id)]);
    state = run(state, { type: 'reloaded', seq: 2, page: await fetchSavedTalentRows(server.list, state.items.length) });
    expect(state.items[0].id).toBe('r25');
    expect(ids(state.items).filter((id) => id === 'r25')).toHaveLength(1);
  });

  it('stops even if the server never ends the list', async () => {
    const list = jest.fn((query: Partial<SavedTalentQuery>) =>
      Promise.resolve({ items: [], nextCursor: `${query.cursor ?? ''}x` }),
    );
    await fetchSavedTalentRows(list, 10);
    expect(list.mock.calls.length).toBeLessThanOrEqual(11);
  });
});

describe('paging decisions', () => {
  const base: SavedTalentPaging = {
    visibleCount: 0,
    nextCursor: 'c1',
    loadingMore: false,
    failed: false,
    emptyPagesInRow: 0,
  };

  it('auto-loads when nothing shows and a cursor is left', () => {
    expect(shouldAutoLoadMore(base)).toBe(true);
    expect(savedTalentFooter(base)).toBe('spinner');
    expect(showsEmptyState(0, 'c1')).toBe(false);
  });

  it('never while a page is in flight', () => {
    expect(shouldAutoLoadMore({ ...base, loadingMore: true })).toBe(false);
    expect(savedTalentFooter({ ...base, loadingMore: true })).toBe('spinner');
  });

  it('not after a failed page: the footer offers Try again', () => {
    expect(shouldAutoLoadMore({ ...base, failed: true })).toBe(false);
    expect(savedTalentFooter({ ...base, failed: true, visibleCount: 3 })).toBe('retry');
  });

  it('stops after empty pages keep coming, and offers Try again', () => {
    const stalled = { ...base, emptyPagesInRow: MAX_EMPTY_AUTO_PAGES };
    expect(shouldAutoLoadMore(stalled)).toBe(false);
    expect(savedTalentFooter(stalled)).toBe('retry');
  });

  it('not when rows show or nothing is left', () => {
    expect(shouldAutoLoadMore({ ...base, visibleCount: 1 })).toBe(false);
    expect(shouldAutoLoadMore({ ...base, nextCursor: null })).toBe(false);
    expect(savedTalentFooter({ ...base, visibleCount: 1 })).toBe('none');
    expect(showsEmptyState(0, null)).toBe(true);
  });
});

describe('createSavedTalentRemovals', () => {
  const DELAY = 1000;

  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  function setup(unsave: (id: string) => Promise<unknown> = () => Promise.resolve({ saved: false })) {
    const scheduler = createDeferredCommitScheduler();
    const unsaveMock = jest.fn(unsave);
    const removals = createSavedTalentRemovals({ scheduler, delayMs: DELAY, unsave: unsaveMock });
    const failures: unknown[] = [];
    const restored: string[] = [];
    removals.onRestore((item) => restored.push(item.id));
    const remove = (id: string) => removals.remove(row(id), (err) => failures.push(err));
    return { scheduler, removals, remove, unsaveMock, failures, restored };
  }

  const settle = async () => {
    await Promise.resolve();
    await Promise.resolve();
  };

  /** A list loaded by a reload stamped from the store. */
  const listed = (stamp: number, list: string[]): SavedTalentState =>
    run(EMPTY_SAVED_TALENT, { type: 'reloaded', seq: stamp, page: page(list) });

  it('hides at once and sends the DELETE only when the window closes', async () => {
    const { removals, remove, unsaveMock } = setup();
    const state = listed(removals.stamp(), ['a', 'b']);
    expect(remove('a')).toBe(true);
    expect(ids(visibleSavedTalent(state, removals.getSnapshot()))).toEqual(['b']);
    expect(unsaveMock).not.toHaveBeenCalled();
    jest.advanceTimersByTime(DELAY);
    await settle();
    expect(unsaveMock).toHaveBeenCalledWith('a');
    expect(ids(visibleSavedTalent(state, removals.getSnapshot()))).toEqual(['b']);
  });

  it('tells subscribers on every change', async () => {
    const { removals, remove } = setup();
    const listener = jest.fn();
    removals.subscribe(listener);
    remove('a');
    removals.undo('a');
    remove('a');
    jest.advanceTimersByTime(DELAY);
    await settle();
    expect(listener).toHaveBeenCalledTimes(4);
  });

  it('Undo cancels the DELETE, sends nothing and brings the row back', () => {
    const { removals, remove, unsaveMock, scheduler, restored } = setup();
    const state = listed(removals.stamp(), ['a', 'b']);
    remove('a');
    expect(removals.undo('a')).toBe(true);
    expect(ids(visibleSavedTalent(state, removals.getSnapshot()))).toEqual(['a', 'b']);
    expect(scheduler.isPending(savedTalentUndoKey('a'))).toBe(false);
    expect(restored).toEqual(['a']);
    jest.advanceTimersByTime(DELAY * 2);
    expect(unsaveMock).not.toHaveBeenCalled();
  });

  it('a screen opened again in the window: hidden, Undo shows it, a commit keeps it gone', async () => {
    const { removals, remove } = setup();
    remove('a');
    // The reopened screen's reload still carries the row (no DELETE yet).
    const reopened = listed(removals.stamp(), ['a', 'b']);
    expect(ids(visibleSavedTalent(reopened, removals.getSnapshot()))).toEqual(['b']);
    removals.undo('a');
    expect(ids(visibleSavedTalent(reopened, removals.getSnapshot()))).toEqual(['a', 'b']);
    remove('a');
    jest.advanceTimersByTime(DELAY);
    await settle();
    expect(ids(visibleSavedTalent(reopened, removals.getSnapshot()))).toEqual(['b']);
  });

  it('a reload sent before the DELETE landed does not bring the row back; a later one is trusted', async () => {
    const { removals, remove } = setup();
    remove('a');
    const before = removals.stamp();
    jest.advanceTimersByTime(DELAY);
    await settle();
    expect(ids(visibleSavedTalent(listed(before, ['a', 'b']), removals.getSnapshot()))).toEqual(['b']);
    // Saved again on a profile, then a fresh reload.
    expect(ids(visibleSavedTalent(listed(removals.stamp(), ['a', 'b']), removals.getSnapshot()))).toEqual(['a', 'b']);
  });

  it('Undo then a second remove starts a fresh window and sends one DELETE', async () => {
    const { removals, remove, unsaveMock } = setup();
    remove('a');
    jest.advanceTimersByTime(DELAY / 2);
    removals.undo('a');
    expect(remove('a')).toBe(true);
    jest.advanceTimersByTime(DELAY / 2);
    expect(unsaveMock).not.toHaveBeenCalled();
    jest.advanceTimersByTime(DELAY / 2);
    await settle();
    expect(unsaveMock).toHaveBeenCalledTimes(1);
  });

  it('ignores a double remove, in the window and while the DELETE is in flight', () => {
    let finish: () => void = () => undefined;
    const { remove, unsaveMock } = setup(
      () =>
        new Promise((resolve) => {
          finish = () => resolve({ saved: false });
        }),
    );
    expect(remove('a')).toBe(true);
    expect(remove('a')).toBe(false);
    jest.advanceTimersByTime(DELAY);
    expect(remove('a')).toBe(false);
    expect(unsaveMock).toHaveBeenCalledTimes(1);
    finish();
  });

  it('Undo after the window closed does nothing', () => {
    const { removals, remove } = setup();
    remove('a');
    jest.advanceTimersByTime(DELAY);
    expect(removals.undo('a')).toBe(false);
  });

  it('a failed DELETE brings the row back, tells the list and reports the error', async () => {
    const error = new Error('offline');
    const { removals, remove, failures, restored } = setup(() => Promise.reject(error));
    const state = listed(removals.stamp(), ['a', 'b']);
    remove('a');
    jest.advanceTimersByTime(DELAY);
    await settle();
    expect(ids(visibleSavedTalent(state, removals.getSnapshot()))).toEqual(['a', 'b']);
    expect(restored).toEqual(['a']);
    expect(failures).toEqual([error]);
    expect(remove('a')).toBe(true);
  });

  it('a pending row past the loaded rows comes back on Undo once its place is loaded', () => {
    const { removals } = setup();
    const all = rows(3);
    removals.remove(all[2], () => undefined);
    // Pull to refresh read page one only; the row is past it.
    let state = run(EMPTY_SAVED_TALENT, {
      type: 'reloaded',
      seq: removals.stamp(),
      page: { items: [all[0]], nextCursor: '1' },
    });
    removals.onRestore((item) => {
      state = run(state, { type: 'restore', item });
    });
    removals.undo('r3');
    expect(ids(state.items)).toEqual(['r1']);
    state = run(state, { type: 'nextPage', reload: state.reload, cursor: '1', page: { items: all.slice(1), nextCursor: null } });
    expect(ids(visibleSavedTalent(state, removals.getSnapshot()))).toEqual(['r1', 'r2', 'r3']);
  });
});

describe('swipe to remove', () => {
  const far = BOARD_SWIPE.COMMIT_DISTANCE;

  it('follows the finger toward the start edge only, mirrored in Arabic', () => {
    expect(unsaveSwipeOffset(-40, false)).toBe(-40);
    expect(unsaveSwipeOffset(40, false)).toBe(0);
    expect(unsaveSwipeOffset(40, true)).toBe(40);
    expect(unsaveSwipeOffset(-40, true)).toBe(0);
  });

  it('commits past the shared swipe distance toward the start edge', () => {
    expect(unsaveSwipeCommits(-far, false)).toBe(true);
    expect(unsaveSwipeCommits(-(far - 1), false)).toBe(false);
    expect(unsaveSwipeCommits(far, false)).toBe(false);
    expect(unsaveSwipeCommits(far, true)).toBe(true);
    expect(unsaveSwipeCommits(-far, true)).toBe(false);
  });
});

it('the empty snapshot hides nothing', () => {
  const state = run(EMPTY_SAVED_TALENT, { type: 'reloaded', seq: 1, page: page(['a']) });
  expect(ids(visibleSavedTalent(state, NONE))).toEqual(['a']);
});
