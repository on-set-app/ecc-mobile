// (jest.mock below is hoisted above these imports by babel-jest.)
import { clearLegacyMotionEffects, LEGACY_MOTION_EFFECTS_STORAGE_KEY } from './legacy-motion-effects';
import { motionAllowed } from './motion';

const mockStorage = new Map<string, string>();
let mockFail = false;
jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(async (key: string) => mockStorage.get(key) ?? null),
    removeItem: jest.fn(async (key: string) => {
      if (mockFail) throw new Error('storage down');
      mockStorage.delete(key);
    }),
  },
}));

beforeEach(() => {
  mockStorage.clear();
  mockFail = false;
});

describe('the old Motion effects switch', () => {
  it('no longer matters: a stored "off" leaves motion to the system setting', () => {
    mockStorage.set(LEGACY_MOTION_EFFECTS_STORAGE_KEY, 'off');
    expect(motionAllowed({ reduceMotion: false })).toBe(true);
    expect(motionAllowed({ reduceMotion: true })).toBe(false);
  });

  it('is deleted at start', async () => {
    mockStorage.set(LEGACY_MOTION_EFFECTS_STORAGE_KEY, 'off');
    mockStorage.set('ecc.other', 'kept');
    await clearLegacyMotionEffects();
    expect(mockStorage.has(LEGACY_MOTION_EFFECTS_STORAGE_KEY)).toBe(false);
    expect(mockStorage.get('ecc.other')).toBe('kept');
  });

  it('never throws when storage fails', async () => {
    mockStorage.set(LEGACY_MOTION_EFFECTS_STORAGE_KEY, 'off');
    mockFail = true;
    await expect(clearLegacyMotionEffects()).resolves.toBeUndefined();
  });
});
