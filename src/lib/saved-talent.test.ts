import type { SavedTalentItem, SavedTalentPage } from '../shared/dto/talent';
import { BOARD_SWIPE } from './project-board';
import {
  EMPTY_SAVED_TALENT,
  appendSavedPage,
  savedTalentReducer,
  savedTalentRemoval,
  unsaveSwipeCommits,
  unsaveSwipeOffset,
  visibleSavedTalent,
  type SavedTalentAction,
  type SavedTalentState,
} from './saved-talent';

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

const ids = (items: readonly SavedTalentItem[]) => items.map((item) => item.id);

describe('appendSavedPage', () => {
  it('appends in server order', () => {
    expect(ids(appendSavedPage([row('a')], [row('b'), row('c')]))).toEqual(['a', 'b', 'c']);
  });

  it('keeps the first copy of a talent that arrives twice', () => {
    const first = row('b', '2026-12-19T10:00:00.000Z');
    const again = row('b', '2026-12-18T10:00:00.000Z');
    const merged = appendSavedPage([row('a'), first], [again, row('c'), row('c')]);
    expect(ids(merged)).toEqual(['a', 'b', 'c']);
    expect(merged[1]).toBe(first);
  });
});

describe('savedTalentReducer: pages', () => {
  it('replaces the list with a first page, deduped', () => {
    const state = run(EMPTY_SAVED_TALENT, { type: 'firstPage', page: page(['a', 'a', 'b'], 'c1') });
    expect(ids(state.items)).toEqual(['a', 'b']);
    expect(state.nextCursor).toBe('c1');
  });

  it('a refresh drops rows the server no longer sends (unsaved elsewhere, blocked, hidden)', () => {
    const state = run(
      EMPTY_SAVED_TALENT,
      { type: 'firstPage', page: page(['a', 'b', 'c'], 'c1') },
      { type: 'firstPage', page: page(['d', 'a']) },
    );
    expect(ids(state.items)).toEqual(['d', 'a']);
    expect(state.nextCursor).toBeNull();
  });

  it('appends the page for the current cursor', () => {
    const state = run(
      EMPTY_SAVED_TALENT,
      { type: 'firstPage', page: page(['a', 'b'], 'c1') },
      { type: 'nextPage', cursor: 'c1', page: page(['b', 'c'], 'c2') },
    );
    expect(ids(state.items)).toEqual(['a', 'b', 'c']);
    expect(state.nextCursor).toBe('c2');
  });

  it('drops a page whose cursor is stale (a refresh landed first)', () => {
    const before = run(
      EMPTY_SAVED_TALENT,
      { type: 'firstPage', page: page(['a'], 'c1') },
      { type: 'firstPage', page: page(['z'], 'c9') },
    );
    expect(run(before, { type: 'nextPage', cursor: 'c1', page: page(['b'], 'c2') })).toBe(before);
  });
});

describe('savedTalentReducer: optimistic remove', () => {
  const loaded = run(EMPTY_SAVED_TALENT, { type: 'firstPage', page: page(['a', 'b', 'c'], 'c1') });

  it('hides the row at once and keeps its place', () => {
    const state = run(loaded, { type: 'hide', id: 'b' });
    expect(ids(visibleSavedTalent(state))).toEqual(['a', 'c']);
    expect(ids(state.items)).toEqual(['a', 'b', 'c']);
  });

  it('ignores a hide for a row that is not listed', () => {
    expect(run(loaded, { type: 'hide', id: 'x' })).toBe(loaded);
  });

  it('drops the row for good when the DELETE succeeds', () => {
    const state = run(loaded, { type: 'hide', id: 'b' }, { type: 'removed', id: 'b' });
    expect(ids(state.items)).toEqual(['a', 'c']);
    expect(state.hidden.size).toBe(0);
  });

  it('rolls back to the same place when the DELETE fails', () => {
    const state = run(loaded, { type: 'hide', id: 'b' }, { type: 'unhide', id: 'b' });
    expect(ids(visibleSavedTalent(state))).toEqual(['a', 'b', 'c']);
  });

  it('keeps a hidden row hidden across a refresh that still sends it', () => {
    const state = run(loaded, { type: 'hide', id: 'b' }, { type: 'firstPage', page: page(['b', 'a']) });
    expect(ids(visibleSavedTalent(state))).toEqual(['a']);
  });

  it('keeps the cursor while rows are removed', () => {
    const state = run(loaded, { type: 'hide', id: 'c' }, { type: 'removed', id: 'c' });
    expect(state.nextCursor).toBe('c1');
  });
});

describe('savedTalentReducer: undo', () => {
  const loaded = run(EMPTY_SAVED_TALENT, { type: 'firstPage', page: page(['a', 'b', 'c']) });

  it('reads the row and its place before the remove', () => {
    expect(savedTalentRemoval(loaded, 'b')).toEqual({ item: loaded.items[1], index: 1 });
    expect(savedTalentRemoval(loaded, 'x')).toBeNull();
  });

  it('puts a removed row back where it stood', () => {
    const removal = savedTalentRemoval(loaded, 'b')!;
    const state = run(
      loaded,
      { type: 'hide', id: 'b' },
      { type: 'removed', id: 'b' },
      { type: 'restore', removal },
    );
    expect(ids(visibleSavedTalent(state))).toEqual(['a', 'b', 'c']);
  });

  it('clamps the place when the list got shorter meanwhile', () => {
    const removal = savedTalentRemoval(loaded, 'c')!;
    const state = run(
      loaded,
      { type: 'hide', id: 'c' },
      { type: 'removed', id: 'c' },
      { type: 'firstPage', page: page(['a']) },
      { type: 'restore', removal },
    );
    expect(ids(state.items)).toEqual(['a', 'c']);
  });

  it('does not duplicate a row a refresh already brought back', () => {
    const removal = savedTalentRemoval(loaded, 'b')!;
    const state = run(
      loaded,
      { type: 'hide', id: 'b' },
      { type: 'removed', id: 'b' },
      { type: 'firstPage', page: page(['b', 'a', 'c']) },
      { type: 'restore', removal },
    );
    expect(ids(state.items)).toEqual(['b', 'a', 'c']);
  });

  it('a failed re-save takes the row out again', () => {
    const removal = savedTalentRemoval(loaded, 'b')!;
    const state = run(
      loaded,
      { type: 'hide', id: 'b' },
      { type: 'removed', id: 'b' },
      { type: 'restore', removal },
      { type: 'removed', id: 'b' },
    );
    expect(ids(visibleSavedTalent(state))).toEqual(['a', 'c']);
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

  it('commits past the board swipe distance toward the start edge', () => {
    expect(unsaveSwipeCommits(-far, false)).toBe(true);
    expect(unsaveSwipeCommits(-(far - 1), false)).toBe(false);
    expect(unsaveSwipeCommits(far, false)).toBe(false);
    expect(unsaveSwipeCommits(far, true)).toBe(true);
    expect(unsaveSwipeCommits(-far, true)).toBe(false);
  });
});
