import {
  INTRO_NEXT_ROUTE,
  INTRO_ROUTE,
  INTRO_STORAGE_KEY,
  INTRO_SEEN_VALUE,
  hasSeenIntro,
  hydrateIntroSeen,
  isIntroSeen,
  markIntroSeen,
  resetIntroSeenForTests,
  signedOutEntryRoute,
  type IntroStorage,
} from './intro';
import { SIGNED_OUT_HREF } from './route-access';

jest.mock('@react-native-async-storage/async-storage', () => {
  const store = new Map<string, string>();
  return {
    __esModule: true,
    default: {
      getItem: jest.fn(async (k: string) => store.get(k) ?? null),
      setItem: jest.fn(async (k: string, v: string) => {
        store.set(k, v);
      }),
    },
  };
});

function memoryStorage(initial: Record<string, string> = {}) {
  const store = new Map(Object.entries(initial));
  const storage: IntroStorage = {
    getItem: async (key) => store.get(key) ?? null,
    setItem: async (key, value) => {
      store.set(key, value);
    },
  };
  return { store, storage };
}

const failingStorage: IntroStorage = {
  getItem: async () => {
    throw new Error('storage unavailable');
  },
  setItem: async () => {
    throw new Error('storage unavailable');
  },
};

beforeEach(() => {
  resetIntroSeenForTests();
});

describe('intro routes', () => {
  it('names the intro route and hands over to the signed-out entry', () => {
    expect(INTRO_ROUTE).toBe('/intro');
    expect(INTRO_NEXT_ROUTE).toBe(SIGNED_OUT_HREF);
    // The Sign up / Sign in choice, not the email screen.
    expect(INTRO_NEXT_ROUTE).toBe('/welcome');
  });
});

describe('intro seen flag', () => {
  it('is unseen on a fresh device', async () => {
    const { storage } = memoryStorage();
    expect(await hasSeenIntro(storage)).toBe(false);
  });

  it('is written under the named, versioned key', async () => {
    const { store, storage } = memoryStorage();
    await markIntroSeen(storage);
    expect(INTRO_STORAGE_KEY).toBe('ecc.intro.seen.v1');
    expect([...store.entries()]).toEqual([[INTRO_STORAGE_KEY, INTRO_SEEN_VALUE]]);
    expect(await hasSeenIntro(storage)).toBe(true);
  });

  it('ignores a value it did not write', async () => {
    const { storage } = memoryStorage({ [INTRO_STORAGE_KEY]: 'maybe' });
    expect(await hasSeenIntro(storage)).toBe(false);
  });

  it('does not read some other key', async () => {
    const { storage } = memoryStorage({ 'ecc.onboarded.v1': '1' });
    expect(await hasSeenIntro(storage)).toBe(false);
  });

  it('treats a failed read as unseen and never throws on a failed write', async () => {
    expect(await hasSeenIntro(failingStorage)).toBe(false);
    await expect(markIntroSeen(failingStorage)).resolves.toBeUndefined();
  });

  it('uses the device storage by default', async () => {
    expect(await hasSeenIntro()).toBe(false);
    await markIntroSeen();
    expect(await hasSeenIntro()).toBe(true);
  });
});

describe('intro seen snapshot (what the gate reads during render)', () => {
  it('is unseen until hydrated', () => {
    expect(isIntroSeen()).toBe(false);
  });

  it('hydrates from storage', async () => {
    const { storage } = memoryStorage({ [INTRO_STORAGE_KEY]: INTRO_SEEN_VALUE });
    await hydrateIntroSeen(storage);
    expect(isIntroSeen()).toBe(true);
  });

  it('stays unseen when storage has nothing', async () => {
    await hydrateIntroSeen(memoryStorage().storage);
    expect(isIntroSeen()).toBe(false);
  });

  it('flips at once on mark, before the write lands and even if it fails', async () => {
    const pending = markIntroSeen(failingStorage);
    expect(isIntroSeen()).toBe(true);
    await pending;
    expect(isIntroSeen()).toBe(true);
  });

  it('a late hydrate never un-sees an intro marked in this run', async () => {
    await markIntroSeen(failingStorage);
    await hydrateIntroSeen(memoryStorage().storage);
    expect(isIntroSeen()).toBe(true);
  });
});

describe('signedOutEntryRoute', () => {
  it('shows the intro first on a device that has never seen it', () => {
    expect(signedOutEntryRoute({ introSeen: false, everSignedIn: false })).toBe(INTRO_ROUTE);
  });

  it('goes straight on once the intro was skipped or finished', () => {
    expect(signedOutEntryRoute({ introSeen: true, everSignedIn: false })).toBe(INTRO_NEXT_ROUTE);
  });

  it('never shows it after a sign-in on this device, even one from an older build', () => {
    expect(signedOutEntryRoute({ introSeen: false, everSignedIn: true })).toBe(INTRO_NEXT_ROUTE);
    expect(signedOutEntryRoute({ introSeen: true, everSignedIn: true })).toBe(INTRO_NEXT_ROUTE);
  });
});
