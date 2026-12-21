const mockStorage = new Map<string, string>();
let mockFail = false;
jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(async (key: string) => {
      if (mockFail) throw new Error('storage down');
      return mockStorage.get(key) ?? null;
    }),
    setItem: jest.fn(async (key: string, value: string) => {
      if (mockFail) throw new Error('storage down');
      mockStorage.set(key, value);
    }),
  },
}));

type Store = typeof import('./motion-effects');

function freshStore(): Store {
  let store!: Store;
  jest.isolateModules(() => {
    // A fresh module per test: the store keeps its value in module state.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    store = require('./motion-effects') as Store;
  });
  return store;
}

beforeEach(() => {
  mockStorage.clear();
  mockFail = false;
});

describe('parseMotionEffects', () => {
  it('reads on and off, and defaults to on for anything else', () => {
    const { parseMotionEffects } = freshStore();
    expect(parseMotionEffects('on')).toBe(true);
    expect(parseMotionEffects('off')).toBe(false);
    expect(parseMotionEffects(null)).toBe(true);
    expect(parseMotionEffects('false')).toBe(true);
  });
});

describe('the motion effects switch', () => {
  it('is on before and after hydrating an empty store', async () => {
    const store = freshStore();
    expect(store.getMotionEffects()).toBe(true);
    await expect(store.hydrateMotionEffects()).resolves.toBe(true);
  });

  it('persists a change and restores it on the next launch', async () => {
    const first = freshStore();
    await first.setMotionEffects(false);
    expect(first.getMotionEffects()).toBe(false);
    expect(mockStorage.get(first.MOTION_EFFECTS_STORAGE_KEY)).toBe('off');

    const next = freshStore();
    expect(next.getMotionEffects()).toBe(true);
    await expect(next.hydrateMotionEffects()).resolves.toBe(false);
  });

  it('tells subscribers about a real change only, and stops after unsubscribe', async () => {
    const store = freshStore();
    const listener = jest.fn();
    const unsubscribe = store.subscribeMotionEffects(listener);
    await store.setMotionEffects(true);
    expect(listener).not.toHaveBeenCalled();
    await store.setMotionEffects(false);
    expect(listener).toHaveBeenCalledTimes(1);
    unsubscribe();
    await store.setMotionEffects(true);
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('still switches for the session when storage fails', async () => {
    const store = freshStore();
    mockFail = true;
    await expect(store.hydrateMotionEffects()).resolves.toBe(true);
    await store.setMotionEffects(false);
    expect(store.getMotionEffects()).toBe(false);
  });
});
