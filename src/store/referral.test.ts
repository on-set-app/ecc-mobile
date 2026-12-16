import {
  PENDING_INVITE_STORAGE_KEY,
  REFERRAL_SEATS_SEEN_STORAGE_KEY,
  clearPendingInvite,
  getPendingInvite,
  getSeatsSeen,
  setPendingInvite,
  setSeatsSeen,
} from './referral';

const mockStorage = new Map<string, string>();
jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(async (key: string) => mockStorage.get(key) ?? null),
    setItem: jest.fn(async (key: string, value: string) => {
      mockStorage.set(key, value);
    }),
    removeItem: jest.fn(async (key: string) => {
      mockStorage.delete(key);
    }),
  },
}));

beforeEach(() => {
  mockStorage.clear();
});

describe('the invite link code kept for sign-up', () => {
  it('is stored normalised under its own key', async () => {
    await setPendingInvite('onset-7kq4 m2xa');
    expect(mockStorage.get(PENDING_INVITE_STORAGE_KEY)).toBe('7KQ4M2XA');
    expect(await getPendingInvite()).toBe('7KQ4M2XA');
  });

  it('is gone once cleared', async () => {
    await setPendingInvite('7KQ4M2XA');
    await clearPendingInvite();
    expect(await getPendingInvite()).toBeNull();
  });

  it('ignores a value that is not a code', async () => {
    await setPendingInvite('??');
    expect(await getPendingInvite()).toBeNull();
  });
});

describe('seats last seen on Invite friends', () => {
  it('round-trips per account', async () => {
    await setSeatsSeen({ userId: 'u1', seatsTotal: 6 });
    expect(mockStorage.has(REFERRAL_SEATS_SEEN_STORAGE_KEY)).toBe(true);
    expect(await getSeatsSeen()).toEqual({ userId: 'u1', seatsTotal: 6 });
  });

  it('reads garbage as never seen', async () => {
    mockStorage.set(REFERRAL_SEATS_SEEN_STORAGE_KEY, '{"userId":3}');
    expect(await getSeatsSeen()).toBeNull();
    mockStorage.set(REFERRAL_SEATS_SEEN_STORAGE_KEY, 'not json');
    expect(await getSeatsSeen()).toBeNull();
  });
});
