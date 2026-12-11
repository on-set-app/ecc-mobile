import type { PushPermission } from './notification-primer';
import { APP_STATE_ACTIVE, createPushPermissionWatcher } from './push-permission-watcher';

const GRANTED: PushPermission = { status: 'granted', canAskAgain: true };
const UNDETERMINED: PushPermission = { status: 'undetermined', canAskAgain: true };
const DENIED: PushPermission = { status: 'denied', canAskAgain: false };

/** Mocked AppState + expo-notifications permission read + registration. */
function harness(initial: PushPermission | null) {
  let current = initial;
  const listeners = new Set<(state: string) => void>();
  const remove = jest.fn();
  const appState = {
    addEventListener: jest.fn((_type: 'change', listener: (state: string) => void) => {
      listeners.add(listener);
      return {
        remove: () => {
          remove();
          listeners.delete(listener);
        },
      };
    }),
  };
  const getPermission = jest.fn(async () => current);
  const register = jest.fn(async () => 'token');
  const watcher = createPushPermissionWatcher({ getPermission, register, appState });
  return {
    watcher,
    getPermission,
    register,
    appState,
    remove,
    setPermission: (next: PushPermission | null) => {
      current = next;
    },
    emit: (state: string) => listeners.forEach((listener) => listener(state)),
    listenerCount: () => listeners.size,
  };
}

/** Lets the awaited permission read and its follow-ups settle. */
const flush = async () => {
  for (let i = 0; i < 5; i += 1) await Promise.resolve();
};

describe('createPushPermissionWatcher', () => {
  test('is unknown (null) until the first read, then holds status + canAskAgain', async () => {
    const h = harness(UNDETERMINED);
    expect(h.watcher.getSnapshot()).toBeNull();
    const onChange = jest.fn();
    h.watcher.subscribe(onChange);
    await flush();
    expect(h.watcher.getSnapshot()).toEqual(UNDETERMINED);
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  test('re-checks when the app returns to the foreground, and only then', async () => {
    const h = harness(DENIED);
    h.watcher.subscribe(() => undefined);
    await flush();
    expect(h.getPermission).toHaveBeenCalledTimes(1);

    h.emit('background');
    h.emit('inactive');
    await flush();
    expect(h.getPermission).toHaveBeenCalledTimes(1);

    h.emit(APP_STATE_ACTIVE);
    await flush();
    expect(h.getPermission).toHaveBeenCalledTimes(2);
  });

  test('switched on in Settings: the snapshot turns granted and the device registers once', async () => {
    const h = harness(DENIED);
    const onChange = jest.fn();
    h.watcher.subscribe(onChange);
    await flush();
    expect(h.register).not.toHaveBeenCalled();

    h.setPermission(GRANTED);
    h.emit(APP_STATE_ACTIVE);
    await flush();
    expect(h.watcher.getSnapshot()).toEqual(GRANTED);
    expect(h.register).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledTimes(2);

    // Later foregrounds with nothing changed: no second registration, no
    // re-render (the snapshot keeps its identity).
    const snapshot = h.watcher.getSnapshot();
    h.emit(APP_STATE_ACTIVE);
    h.emit(APP_STATE_ACTIVE);
    await flush();
    expect(h.register).toHaveBeenCalledTimes(1);
    expect(h.watcher.getSnapshot()).toBe(snapshot);
    expect(onChange).toHaveBeenCalledTimes(2);
  });

  test('already granted at the first read does not register (app start already did)', async () => {
    const h = harness(GRANTED);
    h.watcher.subscribe(() => undefined);
    await flush();
    h.emit(APP_STATE_ACTIVE);
    await flush();
    expect(h.register).not.toHaveBeenCalled();
  });

  test('off, on, off, on registers once per switch-on', async () => {
    const h = harness(UNDETERMINED);
    h.watcher.subscribe(() => undefined);
    await flush();
    h.setPermission(GRANTED);
    await h.watcher.refresh();
    h.setPermission(DENIED);
    await h.watcher.refresh();
    expect(h.watcher.getSnapshot()).toEqual(DENIED);
    h.setPermission(GRANTED);
    await h.watcher.refresh();
    expect(h.register).toHaveBeenCalledTimes(2);
  });

  test('an unavailable read (null) keeps the last answer and never registers', async () => {
    const h = harness(DENIED);
    h.watcher.subscribe(() => undefined);
    await flush();
    h.setPermission(null);
    await h.watcher.refresh();
    expect(h.watcher.getSnapshot()).toEqual(DENIED);
    expect(h.register).not.toHaveBeenCalled();
  });

  test('a failing read or registration is swallowed', async () => {
    const h = harness(DENIED);
    h.watcher.subscribe(() => undefined);
    await flush();
    h.getPermission.mockRejectedValueOnce(new Error('native'));
    await expect(h.watcher.refresh()).resolves.toBeUndefined();
    expect(h.watcher.getSnapshot()).toEqual(DENIED);

    h.register.mockRejectedValueOnce(new Error('network'));
    h.setPermission(GRANTED);
    await expect(h.watcher.refresh()).resolves.toBeUndefined();
    expect(h.watcher.getSnapshot()).toEqual(GRANTED);
  });

  test('a slow, stale read never overwrites a newer one', async () => {
    const h = harness(DENIED);
    h.watcher.subscribe(() => undefined);
    await flush();

    let releaseSlow: (value: PushPermission) => void = () => undefined;
    h.getPermission.mockImplementationOnce(
      () =>
        new Promise<PushPermission>((resolve) => {
          releaseSlow = resolve;
        }),
    );
    const slow = h.watcher.refresh();
    h.setPermission(GRANTED);
    await h.watcher.refresh();
    releaseSlow(DENIED);
    await slow;
    expect(h.watcher.getSnapshot()).toEqual(GRANTED);
    expect(h.register).toHaveBeenCalledTimes(1);
  });

  test('one AppState listener shared by all subscribers, removed with the last', async () => {
    const h = harness(DENIED);
    const offA = h.watcher.subscribe(() => undefined);
    const offB = h.watcher.subscribe(() => undefined);
    await flush();
    expect(h.appState.addEventListener).toHaveBeenCalledTimes(1);
    expect(h.getPermission).toHaveBeenCalledTimes(1);

    offA();
    expect(h.listenerCount()).toBe(1);
    offB();
    offB();
    expect(h.listenerCount()).toBe(0);
    expect(h.remove).toHaveBeenCalledTimes(1);

    // Nobody is listening: a foreground does nothing.
    h.emit(APP_STATE_ACTIVE);
    await flush();
    expect(h.getPermission).toHaveBeenCalledTimes(1);

    // A new subscriber starts again and still knows the last answer, so a
    // switch-on that happened while nobody watched registers.
    h.setPermission(GRANTED);
    h.watcher.subscribe(() => undefined);
    await flush();
    expect(h.appState.addEventListener).toHaveBeenCalledTimes(2);
    expect(h.register).toHaveBeenCalledTimes(1);
  });
});
