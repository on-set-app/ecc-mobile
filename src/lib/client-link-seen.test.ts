// Mock AsyncStorage with an in-memory map (the native module is not in node).
const mockStorage = new Map<string, string>();
let mockFailWrites = false;
jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(async (k: string) => mockStorage.get(k) ?? null),
    setItem: jest.fn(async (k: string, v: string) => {
      if (mockFailWrites) throw new Error('disk full');
      mockStorage.set(k, v);
    }),
  },
}));

import { CLIENT_LINK_SEEN_STORAGE_KEY, getSeenPicks, markPicksSeen } from './client-link-seen';

describe('client link picks seen store', () => {
  beforeEach(() => {
    mockStorage.clear();
    mockFailWrites = false;
  });

  it('starts empty', async () => {
    expect(await getSeenPicks()).toEqual({});
  });

  it('remembers what was opened across reads', async () => {
    await markPicksSeen('l1', '2026-11-10T09:00:00.000Z');
    await markPicksSeen('l2', '2026-11-10T10:00:00.000Z');
    expect(await getSeenPicks()).toEqual({
      l1: '2026-11-10T09:00:00.000Z',
      l2: '2026-11-10T10:00:00.000Z',
    });
  });

  it('keeps both marks when two run at once', async () => {
    await Promise.all([
      markPicksSeen('l1', '2026-11-10T09:00:00.000Z'),
      markPicksSeen('l2', '2026-11-10T10:00:00.000Z'),
    ]);
    expect(Object.keys(await getSeenPicks()).sort()).toEqual(['l1', 'l2']);
  });

  it('survives a corrupt value', async () => {
    mockStorage.set(CLIENT_LINK_SEEN_STORAGE_KEY, '{oops');
    expect(await getSeenPicks()).toEqual({});
  });

  it('still returns the new map when the write fails', async () => {
    mockFailWrites = true;
    expect(await markPicksSeen('l1', '2026-11-10T09:00:00.000Z')).toEqual({
      l1: '2026-11-10T09:00:00.000Z',
    });
  });
});
