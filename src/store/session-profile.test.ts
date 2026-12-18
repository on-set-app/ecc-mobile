import { ApiError, apiRequest } from '../lib/api';
import type { TokenPair } from '../shared/dto/auth';
import { clearSession, hydrateSession, markProfilePresent, markProfileMissing, refreshProfileStatus, setSession, useSession } from './session';
import { getTalentOnboarding, saveTalentOnboarding } from './onboarding';

jest.mock('react', () => ({ useSyncExternalStore: (_subscribe: unknown, getSnapshot: () => unknown) => getSnapshot() }));
jest.mock('@react-native-async-storage/async-storage', () => {
  const store = new Map<string, string>();
  return { __esModule: true, default: {
    getItem: jest.fn(async (key: string) => store.get(key) ?? null),
    setItem: jest.fn(async (key: string, value: string) => { store.set(key, value); }),
    removeItem: jest.fn(async (key: string) => { store.delete(key); }),
  } };
});
jest.mock('../lib/api', () => ({
  ApiError: class extends Error {
    status: number;
    constructor(status: number) { super('test error'); this.status = status; }
  },
  apiRequest: jest.fn(),
}));
// The device binding reaches expo-file-system, which Jest does not load here.
jest.mock('../lib/legacy-takes-device', () => ({ clearLegacyTakes: jest.fn(() => false) }));

const request = jest.mocked(apiRequest);
const pair = (id: string): TokenPair => ({
  accessToken: `access-${id}`, refreshToken: `refresh-${id}`,
  user: { id, role: 'TALENT', roleConfirmed: true },
} as TokenPair);
const settle = async () => { await Promise.resolve(); await Promise.resolve(); };
const profileStatus = () => {
  // useSyncExternalStore is mocked to expose the real store snapshot.
  // eslint-disable-next-line react-hooks/rules-of-hooks
  const state = useSession();
  return state.status === 'signed-in' ? state.profileStatus : state.status;
};

beforeEach(async () => { await clearSession(); request.mockReset(); });

test.each([429, 500])('HTTP %s does not pretend a missing profile exists, and retry can recover', async (status) => {
  request.mockRejectedValueOnce(new ApiError(status, undefined, 'failed'));
  await setSession(pair('first'));
  await settle();
  expect(profileStatus()).toBe('error');
  request.mockRejectedValueOnce(new ApiError(404, undefined, 'missing'));
  await refreshProfileStatus();
  expect(profileStatus()).toBe('missing');
  request.mockResolvedValueOnce({});
  await refreshProfileStatus();
  expect(profileStatus()).toBe('present');
});

test('network failure offers retry instead of allowing Photos', async () => {
  request.mockRejectedValueOnce(new Error('offline'));
  await setSession(pair('first'));
  await settle();
  expect(profileStatus()).toBe('error');
});

test('a previous account’s late successful response cannot mark a new user present', async () => {
  let resolveOld!: (value: unknown) => void;
  request.mockImplementationOnce(() => new Promise((resolve) => { resolveOld = resolve; }));
  await setSession(pair('first'));
  request.mockRejectedValueOnce(new ApiError(404, undefined, 'missing'));
  await setSession(pair('second'));
  await settle();
  resolveOld({});
  await settle();
  expect(profileStatus()).toBe('missing');
});

test('profile creation wins over an older in-flight 404', async () => {
  let rejectOld!: (reason: unknown) => void;
  request.mockImplementationOnce(() => new Promise((_resolve, reject) => { rejectOld = reject; }));
  await setSession(pair('first'));
  markProfilePresent();
  rejectOld(new ApiError(404, undefined, 'missing'));
  await settle();
  expect(profileStatus()).toBe('present');
});

test('token refresh preserves the confirmed profile and the account’s draft', async () => {
  request.mockResolvedValue({});
  await setSession(pair('first'));
  await settle();
  saveTalentOnboarding({ userId: 'first', step: 1 });
  await setSession({ ...pair('first'), accessToken: 'rotated' });
  expect(profileStatus()).toBe('present');
  expect(getTalentOnboarding()?.step).toBe(1);
  expect(request).toHaveBeenCalledTimes(1);
});

test('sign-out removes the prior account’s onboarding draft', async () => {
  request.mockResolvedValue({});
  await setSession(pair('first'));
  saveTalentOnboarding({ userId: 'first', step: 1 });
  await clearSession();
  await setSession(pair('second'));
  expect(getTalentOnboarding()).toBeNull();
  await setSession(pair('first'));
  expect(getTalentOnboarding()).toBeNull();
});

test('cold start restores the current account’s progress before routing', async () => {
  request.mockResolvedValue({});
  await setSession(pair('first'));
  saveTalentOnboarding({ userId: 'first', step: 2 });
  await hydrateSession();
  expect(getTalentOnboarding()?.step).toBe(2);
});

test('Home 404 corrects the profile gate only for the account that requested it', async () => {
  request.mockResolvedValue({});
  await setSession(pair('first'));
  await settle();
  markProfileMissing('old-account');
  expect(profileStatus()).toBe('present');
  markProfileMissing('first');
  expect(profileStatus()).toBe('missing');
});


test('a stalled profile lookup ends in a retry state', async () => {
  jest.useFakeTimers();
  try {
    request.mockImplementationOnce(() => new Promise(() => undefined));
    await setSession(pair('first'));
    expect(profileStatus()).toBe('loading');
    await jest.advanceTimersByTimeAsync(10_000);
    expect(profileStatus()).toBe('error');
  } finally {
    jest.useRealTimers();
  }
});
