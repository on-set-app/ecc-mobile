import { createLeaveGuard, LEAVE_GUARD_MS } from './leave-guard';

describe('createLeaveGuard', () => {
  function clock() {
    let t = 0;
    return { now: () => t, advance: (ms: number) => (t += ms) };
  }

  it('lets the first tap through and refuses a fast second one', () => {
    const c = clock();
    const guard = createLeaveGuard(c.now);
    expect(guard.tryStart()).toBe(true);
    c.advance(150);
    expect(guard.tryStart()).toBe(false);
  });

  it('lets a tap through again once the screen has focus back', () => {
    const guard = createLeaveGuard(clock().now);
    expect(guard.tryStart()).toBe(true);
    guard.release();
    expect(guard.tryStart()).toBe(true);
  });

  // The Welcome bug: a push that never happened left Skip, Get started and
  // Sign in dead until a restart, because only a refocus released the guard.
  it('never stays shut: after a moment a tap goes through even with no refocus', () => {
    const c = clock();
    const guard = createLeaveGuard(c.now);
    expect(guard.tryStart()).toBe(true);
    c.advance(LEAVE_GUARD_MS - 1);
    expect(guard.tryStart()).toBe(false);
    c.advance(1);
    expect(guard.tryStart()).toBe(true);
  });
});
