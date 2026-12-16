const mockStorage = new Map<string, string>();
const mockStorageFailures = { get: false, set: false };
jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(async (key: string) => {
      if (mockStorageFailures.get) throw new Error('read failed');
      return mockStorage.get(key) ?? null;
    }),
    setItem: jest.fn(async (key: string, value: string) => {
      if (mockStorageFailures.set) throw new Error('write failed');
      mockStorage.set(key, value);
    }),
  },
}));

const mockUuidV4 = jest.fn<string, []>();
jest.mock('expo', () => ({ uuid: { v4: () => mockUuidV4() } }));

import { DEVICE_ID_STORAGE_KEY, getDeviceId, resetDeviceIdForTests } from './device-id';

const FIRST_ID = '1b4e28ba-2fa1-41d2-883f-0016d3cca427';
const SECOND_ID = '6fa459ea-ee8a-4ca4-894e-db77e160355e';

beforeEach(() => {
  mockStorage.clear();
  mockStorageFailures.get = false;
  mockStorageFailures.set = false;
  mockUuidV4.mockReset();
  mockUuidV4.mockReturnValueOnce(FIRST_ID).mockReturnValueOnce(SECOND_ID);
  resetDeviceIdForTests();
});

describe('the install id', () => {
  it('is a random UUID made once and kept under its own key', async () => {
    expect(await getDeviceId()).toBe(FIRST_ID);
    expect(mockStorage.get(DEVICE_ID_STORAGE_KEY)).toBe(FIRST_ID);
    expect(await getDeviceId()).toBe(FIRST_ID);
    expect(mockUuidV4).toHaveBeenCalledTimes(1);
  });

  it('is read back from the device after a restart', async () => {
    mockStorage.set(DEVICE_ID_STORAGE_KEY, SECOND_ID);
    expect(await getDeviceId()).toBe(SECOND_ID);
    expect(mockUuidV4).not.toHaveBeenCalled();
  });

  it('is made only once when asked for twice at the same time', async () => {
    const [a, b] = await Promise.all([getDeviceId(), getDeviceId()]);
    expect(a).toBe(FIRST_ID);
    expect(b).toBe(FIRST_ID);
    expect(mockUuidV4).toHaveBeenCalledTimes(1);
  });

  it.each(['', 'x'.repeat(129)])('replaces a stored value that cannot be sent (%p)', async (stored) => {
    mockStorage.set(DEVICE_ID_STORAGE_KEY, stored);
    expect(await getDeviceId()).toBe(FIRST_ID);
    expect(mockStorage.get(DEVICE_ID_STORAGE_KEY)).toBe(FIRST_ID);
  });

  it('stays the same for this run when the device cannot keep it', async () => {
    mockStorageFailures.get = true;
    mockStorageFailures.set = true;
    expect(await getDeviceId()).toBe(FIRST_ID);
    expect(await getDeviceId()).toBe(FIRST_ID);
  });

  it('is null when no UUID can be made, and is not sent', async () => {
    mockUuidV4.mockReset();
    mockUuidV4.mockImplementation(() => {
      throw new Error('no native uuid');
    });
    expect(await getDeviceId()).toBeNull();
  });
});
