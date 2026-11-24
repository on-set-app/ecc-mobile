import AsyncStorage from '@react-native-async-storage/async-storage';

import {
  NATIVE_BASELINE_DONE,
  NATIVE_BASELINE_STORAGE_KEY,
  ensureNativeLtrBaseline,
  type NativeDirectionFlags,
} from './native-baseline';

jest.mock('@react-native-async-storage/async-storage', () => {
  const store = new Map<string, string>();
  return {
    __esModule: true,
    default: {
      getItem: jest.fn(async (k: string) => store.get(k) ?? null),
      setItem: jest.fn(async (k: string, v: string) => {
        store.set(k, v);
      }),
      clear: async () => store.clear(),
    },
  };
});

const storage = AsyncStorage as unknown as {
  getItem: jest.Mock;
  setItem: jest.Mock;
  clear: () => Promise<void>;
};

function nativeFlags(isRTL: boolean): NativeDirectionFlags & {
  allowRTL: jest.Mock;
  forceRTL: jest.Mock;
} {
  return { isRTL, allowRTL: jest.fn(), forceRTL: jest.fn() };
}

beforeEach(async () => {
  await storage.clear();
  jest.clearAllMocks();
});

describe('ensureNativeLtrBaseline', () => {
  it('resets a forced-RTL install (an Arabic user of an earlier build) once', async () => {
    const native = nativeFlags(true);

    await expect(ensureNativeLtrBaseline(native)).resolves.toBe(true);

    expect(native.allowRTL).toHaveBeenCalledWith(false);
    expect(native.forceRTL).toHaveBeenCalledWith(false);
    expect(storage.setItem).toHaveBeenCalledWith(NATIVE_BASELINE_STORAGE_KEY, NATIVE_BASELINE_DONE);
  });

  it('also resets an LTR install once, so allowRTL cannot flip it on an Arabic device later', async () => {
    const native = nativeFlags(false);

    await expect(ensureNativeLtrBaseline(native)).resolves.toBe(true);

    expect(native.allowRTL).toHaveBeenCalledWith(false);
    expect(native.forceRTL).toHaveBeenCalledWith(false);
  });

  it('does nothing on later starts once native is left-to-right', async () => {
    await ensureNativeLtrBaseline(nativeFlags(true));
    const native = nativeFlags(false);

    await expect(ensureNativeLtrBaseline(native)).resolves.toBe(false);

    expect(native.allowRTL).not.toHaveBeenCalled();
    expect(native.forceRTL).not.toHaveBeenCalled();
  });

  it('heals again if native reports RTL after the reset (an old build re-forced it)', async () => {
    await ensureNativeLtrBaseline(nativeFlags(false));
    const native = nativeFlags(true);

    await expect(ensureNativeLtrBaseline(native)).resolves.toBe(true);

    expect(native.forceRTL).toHaveBeenCalledWith(false);
  });

  it('does not throw (or record the reset) when the native flags fail', async () => {
    const native = nativeFlags(true);
    native.forceRTL.mockImplementation(() => {
      throw new Error('native module missing');
    });

    await expect(ensureNativeLtrBaseline(native)).resolves.toBe(false);

    expect(storage.setItem).not.toHaveBeenCalled();
  });

  it('still resets the flags when storage is unavailable', async () => {
    storage.getItem.mockRejectedValueOnce(new Error('storage down'));
    storage.setItem.mockRejectedValueOnce(new Error('storage down'));
    const native = nativeFlags(true);

    await expect(ensureNativeLtrBaseline(native)).resolves.toBe(true);

    expect(native.forceRTL).toHaveBeenCalledWith(false);
  });
});
