import type { NotificationSettings } from '../shared/dto/notification';

import { ApiError } from './api';
import { createPushSwitch, type PushSwitchDeps } from './push-switch';

// ./api reaches for expo-constants at import time; only its error class is needed.
jest.mock('./api', () => ({
  ApiError: class ApiError extends Error {
    status: number;
    code: string | undefined;
    constructor(status: number, code: string | undefined, message: string) {
      super(message);
      this.status = status;
      this.code = code;
    }
  },
}));

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function setup(overrides: Partial<PushSwitchDeps> = {}) {
  const deps: jest.Mocked<PushSwitchDeps> = {
    read: jest.fn().mockResolvedValue({ pushEnabled: true }),
    write: jest.fn().mockImplementation(async (input: NotificationSettings) => input),
    ...overrides,
  } as jest.Mocked<PushSwitchDeps>;
  return { deps, push: createPushSwitch(deps) };
}

describe('the push switch', () => {
  it('is unknown until read, then shows the account setting', async () => {
    const { push } = setup({ read: jest.fn().mockResolvedValue({ pushEnabled: false }) });
    expect(push.getState()).toEqual({ kind: 'unknown' });
    await push.refresh();
    expect(push.getState()).toEqual({ kind: 'ready', pushEnabled: false, saving: false });
  });

  it('is missing on a server without the route (404), and stays put on other failures', async () => {
    const missing = setup({ read: jest.fn().mockRejectedValue(new ApiError(404, 'NOT_FOUND', 'Not found')) });
    await missing.push.refresh();
    expect(missing.push.getState()).toEqual({ kind: 'missing' });

    const offline = setup({ read: jest.fn().mockRejectedValue(new TypeError('Network request failed')) });
    await offline.push.refresh();
    expect(offline.push.getState()).toEqual({ kind: 'unknown' });

    const flaky = setup();
    await flaky.push.refresh();
    flaky.deps.read.mockRejectedValueOnce(new ApiError(500, undefined, 'Server error'));
    await flaky.push.refresh();
    expect(flaky.push.getState()).toEqual({ kind: 'ready', pushEnabled: true, saving: false });
  });

  it('shows a change at once, sends it, and keeps what the server answers', async () => {
    const write = deferred<NotificationSettings>();
    const { push, deps } = setup({ write: jest.fn().mockReturnValue(write.promise) });
    await push.refresh();
    const listener = jest.fn();
    push.subscribe(listener);

    const change = push.change(false);
    expect(push.getState()).toEqual({ kind: 'ready', pushEnabled: false, saving: true });
    expect(deps.write).toHaveBeenCalledWith({ pushEnabled: false });
    write.resolve({ pushEnabled: false });
    await expect(change).resolves.toEqual({ ok: true });
    expect(push.getState()).toEqual({ kind: 'ready', pushEnabled: false, saving: false });
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it('goes back and returns the error when the change is refused', async () => {
    const suspended = new ApiError(403, 'ACCOUNT_SUSPENDED', 'Suspended');
    const { push } = setup({ write: jest.fn().mockRejectedValue(suspended) });
    await push.refresh();
    await expect(push.change(false)).resolves.toEqual({ ok: false, error: suspended });
    expect(push.getState()).toEqual({ kind: 'ready', pushEnabled: true, saving: false });
  });

  it('takes no second change while one is saving', async () => {
    const write = deferred<NotificationSettings>();
    const { push, deps } = setup({ write: jest.fn().mockReturnValue(write.promise) });
    await push.refresh();
    const first = push.change(false);
    await push.change(true);
    expect(deps.write).toHaveBeenCalledTimes(1);
    write.resolve({ pushEnabled: false });
    await first;
  });

  it('never lets a read begun before a change overwrite it', async () => {
    const read = deferred<NotificationSettings>();
    const { push, deps } = setup();
    await push.refresh();
    deps.read.mockReturnValueOnce(read.promise);
    const refreshing = push.refresh();
    await push.change(false);
    read.resolve({ pushEnabled: true });
    await refreshing;
    expect(push.getState()).toEqual({ kind: 'ready', pushEnabled: false, saving: false });
  });

  it('drops a read begun while a change was saving, once the change settles', async () => {
    const write = deferred<NotificationSettings>();
    const read = deferred<NotificationSettings>();
    const { push, deps } = setup({ write: jest.fn().mockReturnValue(write.promise) });
    await push.refresh();
    const change = push.change(false);
    deps.read.mockReturnValueOnce(read.promise);
    const refreshing = push.refresh();
    write.resolve({ pushEnabled: false });
    await change;
    read.resolve({ pushEnabled: true });
    await refreshing;
    expect(push.getState()).toEqual({ kind: 'ready', pushEnabled: false, saving: false });
  });

  it('takes a read begun after a change settled', async () => {
    const { push, deps } = setup();
    await push.refresh();
    await push.change(false);
    deps.read.mockResolvedValueOnce({ pushEnabled: true });
    await push.refresh();
    expect(push.getState()).toEqual({ kind: 'ready', pushEnabled: true, saving: false });
  });

  it('stops telling a listener once it unsubscribes', async () => {
    const { push } = setup();
    const listener = jest.fn();
    const unsubscribe = push.subscribe(listener);
    unsubscribe();
    await push.refresh();
    expect(listener).not.toHaveBeenCalled();
  });
});
