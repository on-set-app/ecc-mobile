import { isShortlistable, selectActions, shortlistMany } from './board-select-actions';

// isRejectable / canCompare come from ./applicant-compare, whose role helpers
// reach ./api (and expo-constants) at import time. Nothing here needs it.
jest.mock('./project-lifecycle', () => ({ isArchivedDraft: () => false }));


const app = (id: string, status: 'SUBMITTED' | 'SHORTLISTED' | 'REJECTED', roleId = 'r1') => ({ id, roleId, status });

describe('the board Select toolbar', () => {
  const selected = [app('a', 'SUBMITTED'), app('b', 'SHORTLISTED'), app('c', 'REJECTED')];

  it('offers Shortlist for the people still waiting, Not this time for the live ones', () => {
    const actions = selectActions({ selected, mayShortlist: true, mayDecide: true, castingOpen: true });
    expect(actions.shortlistIds).toEqual(['a']);
    expect(actions.rejectIds).toEqual(['a', 'b']);
    expect(actions.compareEnabled).toBe(true);
  });

  it('leaves Shortlist out for a reviewer who may not, and on a closed call', () => {
    expect(selectActions({ selected, mayShortlist: false, mayDecide: true, castingOpen: true }).shortlistIds).toBeNull();
    expect(selectActions({ selected, mayShortlist: true, mayDecide: true, castingOpen: false }).shortlistIds).toBeNull();
  });

  it('leaves Not this time out for whoever may not decide', () => {
    expect(selectActions({ selected, mayShortlist: true, mayDecide: false, castingOpen: true }).rejectIds).toBeNull();
  });

  it('compares 2–4 people of one role only', () => {
    expect(selectActions({ selected: [app('a', 'SUBMITTED')], mayShortlist: true, mayDecide: true, castingOpen: true }).compareEnabled).toBe(false);
    const mixed = [app('a', 'SUBMITTED', 'r1'), app('b', 'SUBMITTED', 'r2')];
    expect(selectActions({ selected: mixed, mayShortlist: true, mayDecide: true, castingOpen: true }).compareEnabled).toBe(false);
  });

  it('only a waiting application can be shortlisted', () => {
    expect(isShortlistable('SUBMITTED')).toBe(true);
    expect(isShortlistable('SHORTLISTED')).toBe(false);
    expect(isShortlistable('REJECTED')).toBe(false);
  });

  it('shortlists each in turn, and one refusal does not stop the rest', async () => {
    const error = new Error('closed');
    const send = jest.fn((id: string) => (id === 'b' ? Promise.reject(error) : Promise.resolve()));
    const result = await shortlistMany(['a', 'b', 'c'], send);
    expect(send).toHaveBeenCalledTimes(3);
    expect(result).toEqual({ shortlisted: ['a', 'c'], failed: ['b'], firstError: error });
  });
});
