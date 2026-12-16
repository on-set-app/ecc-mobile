import {
  PENDING_INVITE_STORAGE_KEY,
  PENDING_INVITE_TTL_MS,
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
    expect(JSON.parse(mockStorage.get(PENDING_INVITE_STORAGE_KEY) ?? '{}')).toMatchObject({ code: '7KQ4M2XA' });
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

describe('the invite link code expires', () => {
  const SAVED_AT = Date.UTC(2026, 11, 1);
  let now = SAVED_AT;

  beforeEach(() => {
    now = SAVED_AT;
    jest.spyOn(Date, 'now').mockImplementation(() => now);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('lasts 30 days', () => {
    expect(PENDING_INVITE_TTL_MS).toBe(30 * 24 * 60 * 60 * 1000);
  });

  it('is still there just before 30 days have passed', async () => {
    await setPendingInvite('7KQ4M2XA');
    now = SAVED_AT + PENDING_INVITE_TTL_MS - 1;
    expect(await getPendingInvite()).toBe('7KQ4M2XA');
  });

  it('is gone, and removed from the device, once 30 days have passed', async () => {
    await setPendingInvite('7KQ4M2XA');
    now = SAVED_AT + PENDING_INVITE_TTL_MS;
    expect(await getPendingInvite()).toBeNull();
    expect(mockStorage.has(PENDING_INVITE_STORAGE_KEY)).toBe(false);
  });

  it('starts again when another invite link is opened', async () => {
    await setPendingInvite('7KQ4M2XA');
    now = SAVED_AT + PENDING_INVITE_TTL_MS - 1;
    await setPendingInvite('AUCTHEATRE');
    now = SAVED_AT + PENDING_INVITE_TTL_MS + 1;
    expect(await getPendingInvite()).toBe('AUCTHEATRE');
  });

  it('reads a value saved with no date (an earlier build) as expired', async () => {
    mockStorage.set(PENDING_INVITE_STORAGE_KEY, '7KQ4M2XA');
    expect(await getPendingInvite()).toBeNull();
    expect(mockStorage.has(PENDING_INVITE_STORAGE_KEY)).toBe(false);
  });

  it('reads a date in the future (clock moved back) as expired', async () => {
    mockStorage.set(PENDING_INVITE_STORAGE_KEY, JSON.stringify({ code: '7KQ4M2XA', savedAt: SAVED_AT + 1 }));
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
