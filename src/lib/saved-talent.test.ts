import type { SavedTalentItem, SavedTalentPage } from '../shared/dto/talent';
import { createDeferredCommitScheduler } from './deferred-commit';
import {
  EMPTY_SAVED_TALENT,
  appendSavedPage,
  createSavedTalentRemover,
  mergeFirstPage,
  needsMoreToShow,
  savedTalentReducer,
  savedTalentUndoKey,
  unsaveSwipeCommits,
  unsaveSwipeOffset,
  visibleSavedTalent,
  type SavedTalentAction,
  type SavedTalentState,
} from './saved-talent';
import { BOARD_SWIPE } from './swipe';

function row(id: string, savedAt = '2026-12-19T10:00:00.000Z'): SavedTalentItem {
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

function page(ids: string[], nextCursor: string | null = null): SavedTalentPage {
  return { items: ids.map((id) => row(id)), nextCursor };
}

function run(state: SavedTalentState, ...actions: SavedTalentAction[]): SavedTalentState {
  return actions.reduce(savedTalentReducer, state);
}

/** A reload sent and answered under `seq`. */
function reload(seq: number, p: SavedTalentPage): SavedTalentAction[] {
  return [
    { type: 'reloadStarted', seq },
    { type: 'firstPage', seq, page: p },
  ];
}

const ids = (items: readonly SavedTalentItem[]) => items.map((item) => item.id);

describe('appendSavedPage', () => {
  it('appends in server order', () => {
    expect(ids(appendSavedPage([row('a')], [row('b'), row('c')]))).toEqual(['a', 'b', 'c']);
  });

  it('keeps the first copy of a talent that arrives twice', () => {
    const first = row('b', '2026-12-19T10:00:00.000Z');
    const merged = appendSavedPage([row('a'), first], [row('b', '2026-12-18T10:00:00.000Z'), row('c'), row('c')]);
    expect(ids(merged)).toEqual(['a', 'b', 'c']);
    expect(merged[1]).toBe(first);
  });
});

describe('mergeFirstPage', () => {
  const loaded = [row('a'), row('b'), row('c'), row('d'), row('e')];

  it('keeps the older loaded rows and their cursor past the new page', () => {
    const merged = mergeFirstPage(loaded, 'c-end', page(['n', 'a', 'b'], 'c-b'));
    expect(ids(merged.items)).toEqual(['n', 'a', 'b', 'c', 'd', 'e']);
    expect(merged.nextCursor).toBe('c-end');
  });

  it('drops a row missing from the page inside the range it covers', () => {
    const merged = mergeFirstPage(loaded, 'c-end', page(['a', 'c'], 'c-c'));
    expect(ids(merged.items)).toEqual(['a', 'c', 'd', 'e']);
    expect(merged.nextCursor).toBe('c-end');
  });

  it('takes the page as the whole list when it is the last page', () => {
    const merged = mergeFirstPage(loaded, 'c-end', page(['a', 'b']));
    expect(ids(merged.items)).toEqual(['a', 'b']);
    expect(merged.nextCursor).toBeNull();
  });

  it("starts again from the page when its last row isn't loaded", () => {
    const merged = mergeFirstPage(loaded, 'c-end', page(['x', 'y'], 'c-y'));
    expect(ids(merged.items)).toEqual(['x', 'y']);
    expect(merged.nextCursor).toBe('c-y');
  });

  it('fills an empty list', () => {
    expect(mergeFirstPage([], null, page(['a', 'a', 'b'], 'c1'))).toEqual({
      items: [row('a'), row('b')],
      nextCursor: 'c1',
    });
  });
});

describe('savedTalentReducer: reloads and pages', () => {
  it('merges a focus reload into a longer list instead of cutting it to page one', () => {
    const state = run(
      EMPTY_SAVED_TALENT,
      ...reload(1, page(['a', 'b'], 'c1')),
      { type: 'nextPage', cursor: 'c1', page: page(['c', 'd'], 'c2') },
      ...reload(2, page(['a', 'b'], 'c1')),
    );
    expect(ids(state.items)).toEqual(['a', 'b', 'c', 'd']);
    expect(state.nextCursor).toBe('c2');
  });

  it('ignores a stale reload answer that lands after a newer one', () => {
    const state = run(
      EMPTY_SAVED_TALENT,
      { type: 'reloadStarted', seq: 1 },
      { type: 'reloadStarted', seq: 2 },
      { type: 'firstPage', seq: 2, page: page(['new']) },
      { type: 'firstPage', seq: 1, page: page(['old']) },
    );
    expect(ids(state.items)).toEqual(['new']);
  });

  it('appends the page for the current cursor, deduped', () => {
    const state = run(
      EMPTY_SAVED_TALENT,
      ...reload(1, page(['a', 'b'], 'c1')),
      { type: 'nextPage', cursor: 'c1', page: page(['b', 'c'], 'c2') },
    );
    expect(ids(state.items)).toEqual(['a', 'b', 'c']);
    expect(state.nextCursor).toBe('c2');
  });

  it('drops a page whose cursor is stale', () => {
    const before = run(EMPTY_SAVED_TALENT, ...reload(1, page(['a'], 'c1')), ...reload(2, page(['z'], 'c9')));
    expect(run(before, { type: 'nextPage', cursor: 'c1', page: page(['b'], 'c2') })).toBe(before);
  });
});

describe('savedTalentReducer: hidden and removed rows', () => {
  const loaded = run(EMPTY_SAVED_TALENT, ...reload(1, page(['a', 'b', 'c'], 'c1')));

  it('hides the row at once and keeps its place for a rollback', () => {
    const hidden = run(loaded, { type: 'hide', id: 'b' });
    expect(ids(visibleSavedTalent(hidden))).toEqual(['a', 'c']);
    expect(ids(visibleSavedTalent(run(hidden, { type: 'unhide', id: 'b' })))).toEqual(['a', 'b', 'c']);
  });

  it('ignores a hide for a row that is not listed', () => {
    expect(run(loaded, { type: 'hide', id: 'x' })).toBe(loaded);
  });

  it('keeps a pending row hidden through a reload that still sends it', () => {
    const state = run(loaded, { type: 'hide', id: 'b' }, ...reload(2, page(['b', 'a', 'c'], 'c1')));
    expect(ids(visibleSavedTalent(state))).toEqual(['a', 'c']);
  });

  it('hides rows pending in a window this screen did not start', () => {
    const pending = (id: string) => id === 'c';
    expect(ids(visibleSavedTalent(loaded, pending))).toEqual(['a', 'b']);
  });

  it('drops the row for good when the DELETE succeeds', () => {
    const state = run(loaded, { type: 'hide', id: 'b' }, { type: 'removed', id: 'b' });
    expect(ids(state.items)).toEqual(['a', 'c']);
    expect(state.hidden.size).toBe(0);
    expect(state.nextCursor).toBe('c1');
  });

  it('a reload sent before the DELETE landed does not bring the row back', () => {
    const state = run(
      loaded,
      { type: 'hide', id: 'b' },
      { type: 'reloadStarted', seq: 2 },
      { type: 'removed', id: 'b' },
      { type: 'firstPage', seq: 2, page: page(['a', 'b', 'c'], 'c1') },
    );
    expect(ids(visibleSavedTalent(state))).toEqual(['a', 'c']);
  });

  it('a reload sent after the DELETE is trusted (saved again on a profile)', () => {
    const state = run(
      loaded,
      { type: 'hide', id: 'b' },
      { type: 'removed', id: 'b' },
      ...reload(2, page(['b', 'a', 'c'], 'c1')),
    );
    expect(ids(visibleSavedTalent(state))).toEqual(['b', 'a', 'c']);
    expect(state.gone.size).toBe(0);
  });
});

describe('needsMoreToShow', () => {
  it('keeps loading when nothing shows but a cursor is left', () => {
    expect(needsMoreToShow(0, 'c1')).toBe(true);
  });

  it('is empty only with no rows and no cursor', () => {
    expect(needsMoreToShow(0, null)).toBe(false);
    expect(needsMoreToShow(2, 'c1')).toBe(false);
  });

  it('an empty visible list with a cursor (every loaded row removed)', () => {
    const state = run(EMPTY_SAVED_TALENT, ...reload(1, page(['a'], 'c1')), { type: 'hide', id: 'a' });
    expect(needsMoreToShow(visibleSavedTalent(state).length, state.nextCursor)).toBe(true);
  });
});

describe('createSavedTalentRemover', () => {
  const DELAY = 1000;

  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  function setup(unsave: (id: string) => Promise<unknown> = () => Promise.resolve({ saved: false })) {
    const scheduler = createDeferredCommitScheduler();
    let state = run(EMPTY_SAVED_TALENT, ...reload(1, page(['a', 'b'])));
    const unsaveMock = jest.fn(unsave);
    const failures: unknown[] = [];
    const remover = createSavedTalentRemover({
      scheduler,
      delayMs: DELAY,
      unsave: unsaveMock,
      dispatch: (action) => {
        state = savedTalentReducer(state, action);
      },
    });
    const remove = (id: string) => remover.remove(id, (err) => failures.push(err));
    return { scheduler, remover, remove, unsaveMock, failures, state: () => state };
  }

  const settle = async () => {
    await Promise.resolve();
    await Promise.resolve();
  };

  it('hides at once and sends the DELETE only when the window closes', async () => {
    const { remove, unsaveMock, state } = setup();
    expect(remove('a')).toBe(true);
    expect(ids(visibleSavedTalent(state()))).toEqual(['b']);
    expect(unsaveMock).not.toHaveBeenCalled();
    jest.advanceTimersByTime(DELAY);
    await settle();
    expect(unsaveMock).toHaveBeenCalledWith('a');
    expect(ids(state().items)).toEqual(['b']);
  });

  it('Undo cancels the DELETE and sends nothing', () => {
    const { remover, remove, unsaveMock, state, scheduler } = setup();
    remove('a');
    expect(remover.undo('a')).toBe(true);
    expect(ids(visibleSavedTalent(state()))).toEqual(['a', 'b']);
    expect(scheduler.isPending(savedTalentUndoKey('a'))).toBe(false);
    jest.advanceTimersByTime(DELAY * 2);
    expect(unsaveMock).not.toHaveBeenCalled();
  });

  it('Undo then a second remove starts a fresh window and sends one DELETE', async () => {
    const { remover, remove, unsaveMock, state } = setup();
    remove('a');
    jest.advanceTimersByTime(DELAY / 2);
    remover.undo('a');
    expect(remove('a')).toBe(true);
    jest.advanceTimersByTime(DELAY / 2);
    expect(unsaveMock).not.toHaveBeenCalled();
    jest.advanceTimersByTime(DELAY / 2);
    await settle();
    expect(unsaveMock).toHaveBeenCalledTimes(1);
    expect(ids(state().items)).toEqual(['b']);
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
    const { remover, remove } = setup();
    remove('a');
    jest.advanceTimersByTime(DELAY);
    expect(remover.undo('a')).toBe(false);
  });

  it('a failed DELETE shows the row again where it was and reports the error', async () => {
    const error = new Error('offline');
    const { remove, failures, state } = setup(() => Promise.reject(error));
    remove('a');
    jest.advanceTimersByTime(DELAY);
    await settle();
    expect(ids(visibleSavedTalent(state()))).toEqual(['a', 'b']);
    expect(failures).toEqual([error]);
    expect(remove('a')).toBe(true);
  });
});

describe('swipe to remove', () => {
  const far = BOARD_SWIPE.COMMIT_DISTANCE;

  it('follows the finger toward the start edge only (left in English)', () => {
    expect(unsaveSwipeOffset(-40, false)).toBe(-40);
    expect(unsaveSwipeOffset(40, false)).toBe(0);
  });

  it('mirrors in Arabic: the start edge is on the right', () => {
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
