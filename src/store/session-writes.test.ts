// Session writes run in order through one queue (session.ts): a patch never
// writes back tokens a refresh replaced, and nothing lands after a sign-out.
// (jest.mock calls below are hoisted above these imports by babel-jest.)
import AsyncStorage from '@react-native-async-storage/async-storage';

import type { TokenPair } from '../shared/dto/auth';
import {
  clearSession,
  getAccessToken,
  getRefreshToken,
  markAccountTypeRequired,
  setRefreshedSession,
  setSession,
  setSessionUser,
  updateSessionPair,
} from './session';

jest.mock('@react-native-async-storage/async-storage', () => {
  const store = new Map<string, string>();
  // Every storage call takes a turn of the event loop, as on a device.
  const later = <T>(value: () => T) => new Promise<T>((resolve) => setTimeout(() => resolve(value()), 0));
  return {
    __esModule: true,
    default: {
      getItem: jest.fn((k: string) => later(() => store.get(k) ?? null)),
      setItem: jest.fn((k: string, v: string) => later(() => void store.set(k, v))),
      removeItem: jest.fn((k: string) => later(() => void store.delete(k))),
    },
  };
});
jest.mock('../lib/api', () => ({ ApiError: class extends Error {}, apiRequest: jest.fn(async () => ({})) }));
jest.mock('../lib/legacy-takes-device', () => ({ clearLegacyTakes: jest.fn(() => false) }));

function pair(n: number, over: Partial<TokenPair['user']> = {}): TokenPair {
  return {
    accessToken: `access-${n}`,
    refreshToken: `refresh-${n}`,
    expiresIn: 900,
    user: { id: 'u1', role: 'TALENT', roleConfirmed: true, locale: 'en', fullName: 'Mona Zaki', ...over },
  } as TokenPair;
}

async function stored(): Promise<TokenPair | null> {
  const raw = await AsyncStorage.getItem('ecc.session.v1');
  return raw ? (JSON.parse(raw) as TokenPair) : null;
}

beforeEach(async () => {
  await clearSession();
});

describe('session writes', () => {
  it('patches the pair as the refresh before it left it, not as it was when called', async () => {
    await setSession(pair(1));
    const refresh = setSession(pair(2));
    const patch = setSessionUser({ emailVerified: true });
    await Promise.all([refresh, patch]);
    expect(getAccessToken()).toBe('access-2');
    expect(await stored()).toMatchObject({ accessToken: 'access-2', user: { emailVerified: true } });
  });

  it('lands nothing after a sign-out started', async () => {
    await setSession(pair(1));
    const signOut = clearSession();
    const patch = setSessionUser({ emailVerified: true });
    await Promise.all([signOut, patch]);
    expect(getAccessToken()).toBeNull();
    expect(await stored()).toBeNull();
  });

  it('does not restore a session from a refresh that finishes during a sign-out', async () => {
    await setSession(pair(1));
    const signOut = clearSession();
    const kept = await setRefreshedSession(pair(2), 'refresh-1');
    await signOut;
    expect(kept).toBe(false);
    expect(getRefreshToken()).toBeNull();
    expect(await stored()).toBeNull();
  });

  it('drops a refreshed pair made from a refresh token the session no longer holds', async () => {
    await setSession(pair(1));
    await setSession(pair(2));
    expect(await setRefreshedSession(pair(3), 'refresh-1')).toBe(false);
    expect(getAccessToken()).toBe('access-2');
    expect(await setRefreshedSession(pair(3), 'refresh-2')).toBe(true);
    expect(getAccessToken()).toBe('access-3');
  });

  it('does nothing while signed out', async () => {
    expect(await updateSessionPair((p) => ({ pair: p }))).toBe(false);
  });

  it('forgets the pre-auth role older builds left', async () => {
    await AsyncStorage.setItem('ecc.prelaunch.role', 'TALENT');
    await clearSession();
    expect(await AsyncStorage.getItem('ecc.prelaunch.role')).toBeNull();
  });
});

describe('403 ACCOUNT_TYPE_REQUIRED', () => {
  it('marks the session typeless once, for a refusal made with the current token', async () => {
    await setSession(pair(1));
    expect(await markAccountTypeRequired('access-1')).toBe(true);
    expect(await stored()).toMatchObject({ user: { roleConfirmed: false } });
    expect(await markAccountTypeRequired('access-1')).toBe(false);
  });

  it('ignores a refusal made with an older token (the type was chosen since)', async () => {
    await setSession(pair(1, { roleConfirmed: false }));
    await setSession(pair(2));
    expect(await markAccountTypeRequired('access-1')).toBe(false);
    expect(await stored()).toMatchObject({ accessToken: 'access-2', user: { roleConfirmed: true } });
  });
});
