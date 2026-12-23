import AsyncStorage from '@react-native-async-storage/async-storage';

import { ApiError, apiRequest } from '../lib/api';
import { launchRecheckHref } from '../lib/launch-recheck';
import type { TokenPair } from '../shared/dto/auth';
import {
  clearSession,
  hydrateSession,
  markAccountTypeRequired,
  setSession,
  useSession,
  type SessionState,
} from './session';

// =============================================================================
// The launch opens from the remembered session and profile answer, and
// checks with the server behind it (src/store/session.ts, PROFILE_CHECK_KEY).
// =============================================================================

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
    code?: string;
    constructor(status: number, code?: string) { super('test error'); this.status = status; this.code = code; }
  },
  apiRequest: jest.fn(),
}));
jest.mock('../lib/legacy-takes-device', () => ({ clearLegacyTakes: jest.fn(() => false) }));

const PROFILE_CHECK_KEY = 'ecc.profile-check.v1';
const request = jest.mocked(apiRequest);
const pair = (id: string, role: 'TALENT' | 'PRODUCER' = 'TALENT'): TokenPair => ({
  accessToken: `access-${id}`, refreshToken: `refresh-${id}`,
  user: { id, role, roleConfirmed: true },
} as TokenPair);
const settle = async () => { for (let i = 0; i < 3; i += 1) await new Promise((resolve) => setTimeout(resolve, 0)); };
/** A check that has not answered yet; every one answers after its test (no timer left behind). */
const held: ((value: unknown) => void)[] = [];
const hold = () => new Promise((resolve) => { held.push(resolve); });
afterEach(async () => {
  held.splice(0).forEach((answer) => answer({}));
  await settle();
});
// useSyncExternalStore is mocked to hand back the store's snapshot.
// eslint-disable-next-line react-hooks/rules-of-hooks
const session = (): SessionState => useSession();
const remembered = async () => AsyncStorage.getItem(PROFILE_CHECK_KEY);

/** Sign in, let the profile check answer 200, and leave the app: the next launch is "cold". */
async function signInConfirmed(p: TokenPair) {
  request.mockResolvedValueOnce({});
  await setSession(p);
  await settle();
}

beforeEach(async () => {
  await clearSession();
  request.mockReset();
});

test('a first launch with nothing remembered waits for the check, as before', async () => {
  await signInConfirmed(pair('first'));
  await AsyncStorage.removeItem(PROFILE_CHECK_KEY);
  let answer!: (value: unknown) => void;
  request.mockImplementationOnce(() => new Promise((resolve) => { answer = resolve; }));
  await hydrateSession();
  expect(session()).toMatchObject({ status: 'signed-in', profileStatus: 'loading' });
  answer({});
  await settle();
  expect(session()).toMatchObject({ profileStatus: 'present' });
  expect(await remembered()).not.toBeNull();
});

test('a confirmed profile is remembered for that account and type', async () => {
  await signInConfirmed(pair('first'));
  expect(JSON.parse((await remembered()) ?? 'null')).toEqual({ userId: 'first', role: 'TALENT', status: 'present' });
});

test('the next launch opens at once from the remembered answer, then the check confirms it', async () => {
  await signInConfirmed(pair('first'));
  let answer!: (value: unknown) => void;
  request.mockImplementationOnce(() => new Promise((resolve) => { answer = resolve; }));
  await hydrateSession();
  // No wait on the server: the gate routes on this.
  expect(session()).toMatchObject({ status: 'signed-in', profileStatus: 'present', profileRemembered: true });
  expect(request).toHaveBeenLastCalledWith('/talents/me');
  answer({});
  await settle();
  const now = session();
  expect(now).toMatchObject({ profileStatus: 'present' });
  expect(now.status === 'signed-in' && now.profileRemembered).toBeFalsy();
});

test('a check that cannot answer keeps the remembered launch open', async () => {
  await signInConfirmed(pair('first'));
  request.mockRejectedValueOnce(new Error('offline'));
  await hydrateSession();
  await settle();
  expect(session()).toMatchObject({ profileStatus: 'present', profileRemembered: true });
  expect(await remembered()).not.toBeNull();
});

test('the server says the profile is gone: missing, forgotten, and the gate runs again', async () => {
  await signInConfirmed(pair('first'));
  request.mockRejectedValueOnce(new ApiError(404, undefined, 'missing'));
  await hydrateSession();
  const opened = session();
  await settle();
  const answered = session();
  expect(answered).toMatchObject({ profileStatus: 'missing' });
  expect(await remembered()).toBeNull();
  expect(launchRecheckHref(opened, answered)).toBe('/');
});

test('the server ended the session: signed out, and nothing remembered stays', async () => {
  await signInConfirmed(pair('first'));
  // The refresh was refused (src/lib/api.ts): the session is cleared.
  request.mockImplementationOnce(async () => {
    await clearSession();
    throw new ApiError(401, undefined, 'expired');
  });
  await hydrateSession();
  await settle();
  expect(session().status).toBe('signed-out');
  expect(await remembered()).toBeNull();
});

test('a suspended account reads as before: the check answers, the launch stays', async () => {
  // The server refuses a suspended account's writes only; GET /talents/me answers.
  await signInConfirmed(pair('first'));
  request.mockResolvedValueOnce({});
  await hydrateSession();
  const opened = session();
  await settle();
  expect(session()).toMatchObject({ status: 'signed-in', profileStatus: 'present' });
  expect(launchRecheckHref(opened, session())).toBeNull();
});

test('an account with no type now forgets the remembered profile', async () => {
  await signInConfirmed(pair('first'));
  expect(await markAccountTypeRequired('access-first')).toBe(true);
  await settle();
  expect(session()).toMatchObject({ profileStatus: 'missing' });
  expect(await remembered()).toBeNull();
});

test('another account never opens from what was remembered for the first', async () => {
  await signInConfirmed(pair('first'));
  const stale = await remembered();
  await clearSession();
  // Even if an older build left the first account's answer behind.
  await AsyncStorage.setItem(PROFILE_CHECK_KEY, stale ?? '');
  request.mockRejectedValueOnce(new ApiError(404, undefined, 'missing'));
  await setSession(pair('second'));
  await settle();
  await AsyncStorage.setItem(PROFILE_CHECK_KEY, stale ?? '');
  request.mockImplementationOnce(hold);
  await hydrateSession();
  expect(session()).toMatchObject({ profileStatus: 'loading' });
});

test('the same account with another type does not open from the old type\'s answer', async () => {
  await signInConfirmed(pair('first', 'TALENT'));
  const stale = await remembered();
  request.mockResolvedValueOnce({});
  await setSession(pair('first', 'PRODUCER'));
  await settle();
  await AsyncStorage.setItem(PROFILE_CHECK_KEY, stale ?? '');
  request.mockImplementation(hold);
  await hydrateSession();
  expect(session()).toMatchObject({ profileStatus: 'loading' });
});

test('the account behind the session changing runs the gate again', () => {
  const a: SessionState = { status: 'signed-in', pair: pair('first'), onboarded: true, profileStatus: 'present' };
  const b: SessionState = { status: 'signed-in', pair: pair('second'), onboarded: true, profileStatus: 'loading' };
  expect(launchRecheckHref(a, b)).toBe('/');
  // A sign-in from Welcome is not a change: its own screens route it.
  expect(launchRecheckHref({ status: 'signed-out', onboarded: true }, b)).toBeNull();
  // A profile marked missing while not opened from memory routes as before.
  expect(launchRecheckHref(a, { ...a, profileStatus: 'missing' })).toBeNull();
});

test('signing out forgets the remembered answer; the next launch is a first launch', async () => {
  await signInConfirmed(pair('first'));
  expect(await remembered()).not.toBeNull();
  await clearSession();
  expect(await remembered()).toBeNull();
  await hydrateSession();
  expect(session().status).toBe('signed-out');
});

test('a check answering just as the person signs out leaves nothing remembered', async () => {
  let answer!: (value: unknown) => void;
  request.mockImplementationOnce(() => new Promise((resolve) => { answer = resolve; }));
  await setSession(pair('first'));
  const out = clearSession();
  answer({});
  await out;
  await settle();
  expect(await remembered()).toBeNull();
});
