import {
  clearSyncedLocale,
  getStoredLocale,
  getSyncedLocale,
  resolveInitialLocale,
  setStoredLocale,
  setSyncedLocale,
  shouldSyncLocale,
} from './locale-preference';

jest.mock('@react-native-async-storage/async-storage', () => {
  const store = new Map<string, string>();
  return {
    __esModule: true,
    default: {
      getItem: jest.fn(async (k: string) => store.get(k) ?? null),
      setItem: jest.fn(async (k: string, v: string) => {
        store.set(k, v);
      }),
      removeItem: jest.fn(async (k: string) => {
        store.delete(k);
      }),
    },
  };
});

describe('resolveInitialLocale', () => {
  it('prefers the stored choice over the device language', () => {
    expect(resolveInitialLocale('en', 'ar')).toBe('en');
    expect(resolveInitialLocale('ar', 'en')).toBe('ar');
  });

  it('falls back to the device language, and Arabic for anything not English', () => {
    expect(resolveInitialLocale(null, 'en')).toBe('en');
    expect(resolveInitialLocale(null, 'fr')).toBe('ar');
    expect(resolveInitialLocale(null, undefined)).toBe('ar');
  });

  // Owner decision 2026-12-12: the first launch follows the phone.
  it.each([
    ['en', 'en'],
    ['EN', 'en'],
    ['en-GB', 'en'],
    ['en_US', 'en'],
    ['ar', 'ar'],
    ['ar-EG', 'ar'],
    ['fr', 'ar'],
    ['de-DE', 'ar'],
    ['', 'ar'],
    [null, 'ar'],
    [undefined, 'ar'],
  ] as const)('first launch on a phone set to %j starts in %s', (device, expected) => {
    expect(resolveInitialLocale(null, device)).toBe(expected);
  });
});

describe('stored locale', () => {
  it('round-trips a choice and ignores junk', async () => {
    expect(await getStoredLocale()).toBeNull();
    await setStoredLocale('en');
    expect(await getStoredLocale()).toBe('en');
  });
});

describe('shouldSyncLocale', () => {
  it('syncs on first run (nothing synced yet) and after an explicit change', () => {
    expect(shouldSyncLocale('ar', null)).toBe(true);
    expect(shouldSyncLocale('en', 'ar')).toBe(true);
  });

  it('does not PATCH again on a normal start', () => {
    expect(shouldSyncLocale('ar', 'ar')).toBe(false);
  });

  it('remembers what was synced, and forgets it on sign-out', async () => {
    await setSyncedLocale('en');
    expect(await getSyncedLocale()).toBe('en');
    await clearSyncedLocale();
    expect(await getSyncedLocale()).toBeNull();
  });
});
