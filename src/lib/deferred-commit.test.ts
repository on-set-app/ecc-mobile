import { createDeferredCommitScheduler, UNDO_COMMIT_DELAY_MS, UNDO_WINDOW_MS } from './deferred-commit';

describe('createDeferredCommitScheduler', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('commits once the window closes', () => {
    const s = createDeferredCommitScheduler();
    const commit = jest.fn();
    s.schedule('a', commit, 6000);
    jest.advanceTimersByTime(5999);
    expect(commit).not.toHaveBeenCalled();
    jest.advanceTimersByTime(1);
    expect(commit).toHaveBeenCalledTimes(1);
    expect(s.pendingKeys()).toEqual([]);
  });

  it('isPending tracks the window', () => {
    const s = createDeferredCommitScheduler();
    s.schedule('a', jest.fn(), 100);
    expect(s.isPending('a')).toBe(true);
    jest.advanceTimersByTime(100);
    expect(s.isPending('a')).toBe(false);
  });

  it('the commit lands after the Undo toast is gone', () => {
    expect(UNDO_COMMIT_DELAY_MS).toBeGreaterThan(UNDO_WINDOW_MS);
  });

  it('never commits after cancel (Undo)', () => {
    const s = createDeferredCommitScheduler();
    const commit = jest.fn();
    s.schedule('a', commit, 6000);
    expect(s.cancel('a')).toBe(true);
    jest.advanceTimersByTime(10_000);
    expect(commit).not.toHaveBeenCalled();
    expect(s.cancel('a')).toBe(false);
  });

  it('flush commits everything pending exactly once', () => {
    const s = createDeferredCommitScheduler();
    const a = jest.fn();
    const b = jest.fn();
    s.schedule('a', a, 6000);
    s.schedule('b', b, 6000);
    s.flush();
    jest.advanceTimersByTime(10_000);
    expect(a).toHaveBeenCalledTimes(1);
    expect(b).toHaveBeenCalledTimes(1);
  });

  it('rescheduling a key commits the earlier one first', () => {
    const s = createDeferredCommitScheduler();
    const first = jest.fn();
    const second = jest.fn();
    s.schedule('a', first, 6000);
    s.schedule('a', second, 6000);
    expect(first).toHaveBeenCalledTimes(1);
    expect(second).not.toHaveBeenCalled();
    jest.advanceTimersByTime(6000);
    expect(second).toHaveBeenCalledTimes(1);
  });
});
