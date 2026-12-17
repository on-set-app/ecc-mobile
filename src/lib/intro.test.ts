// The routing decision itself is tested in intro-gate.test.ts.
import {
  INTRO_STORAGE_KEY,
  INTRO_SEEN_VALUE,
  hasSeenIntro,
  hydrateIntroSeen,
  isIntroSeen,
  isSignedOutSinceLaunch,
  markIntroSeen,
  noteSessionStatus,
  resetIntroSeenForTests,
  type IntroStorage,
} from './intro';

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

describe('intro seen flag', () => {
  it('is unseen on a fresh device', async () => {
    const { storage } = memoryStorage();
    expect(await hasSeenIntro(storage)).toBe(false);
  });

  it('is written under the named, versioned key', async () => {
    const { store, storage } = memoryStorage();
    await markIntroSeen(storage);
    expect(INTRO_STORAGE_KEY).toBe('ecc.intro.seen.v2');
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

  // v1 was also written by every sign-in, so on a device that signed in it
  // says nothing about whether the photos were ever shown.
  it('ignores the v1 flag', async () => {
    const { storage } = memoryStorage({ 'ecc.intro.seen.v1': INTRO_SEEN_VALUE });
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

describe('signed out since launch (what the gate reads during render)', () => {
  it('is false until the session settles', () => {
    noteSessionStatus('loading');
    expect(isSignedOutSinceLaunch()).toBe(false);
  });

  it('is true for a launch that hydrated signed out', () => {
    noteSessionStatus('loading');
    noteSessionStatus('signed-out');
    expect(isSignedOutSinceLaunch()).toBe(true);
  });

  it('stays false when a signed-in launch loses its session', () => {
    noteSessionStatus('signed-in');
    noteSessionStatus('signed-out');
    expect(isSignedOutSinceLaunch()).toBe(false);
  });
});
