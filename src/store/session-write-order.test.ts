import AsyncStorage from '@react-native-async-storage/async-storage';

import type { TokenPair } from '../shared/dto/auth';
import { clearSession, getAccessToken, setSession, setSessionPlan } from './session';

// The session in memory is updated before it is saved, and what is saved is
// the pair just put in memory, so the last write is always the latest pair:
// a plan write racing a token refresh never saves stale tokens back.

jest.mock('react', () => ({ useSyncExternalStore: (_s: unknown, getSnapshot: () => unknown) => getSnapshot() }));
jest.mock('@react-native-async-storage/async-storage', () => {
  const store = new Map<string, string>();
  return {
    __esModule: true,
    default: {
      getItem: jest.fn(async (key: string) => store.get(key) ?? null),
      setItem: jest.fn(async (key: string, value: string) => {
        store.set(key, value);
      }),
      removeItem: jest.fn(async (key: string) => {
        store.delete(key);
      }),
    },
  };
});
jest.mock('../lib/api', () => ({
  ApiError: class extends Error {},
  apiRequest: jest.fn(async () => ({})),
}));
jest.mock('../lib/legacy-takes-device', () => ({ clearLegacyTakes: jest.fn(() => false) }));

const TOKEN_KEY = 'ecc.session.v1';
const pair = (access: string): TokenPair =>
  ({ accessToken: access, refreshToken: `r-${access}`, user: { id: 'u1', role: 'TALENT', roleConfirmed: true } }) as TokenPair;

async function saved(): Promise<TokenPair> {
  return JSON.parse((await AsyncStorage.getItem(TOKEN_KEY)) ?? 'null') as TokenPair;
}

beforeEach(async () => {
  await clearSession();
});

test('a token refresh is in memory before its save resolves', async () => {
  await setSession(pair('a1'));
  const refreshing = setSession(pair('a2'));
  expect(getAccessToken()).toBe('a2');
  await refreshing;
  expect((await saved()).accessToken).toBe('a2');
});

test('a plan saved while a refresh is saving keeps the new tokens', async () => {
  await setSession(pair('a1'));
  const refreshing = setSession(pair('a2'));
  const planning = setSessionPlan('u1', { plan: 'PRO', planChangedAt: null });
  await Promise.all([refreshing, planning]);
  const stored = await saved();
  expect(stored.accessToken).toBe('a2');
  expect(stored.user.plan).toBe('PRO');
  expect(getAccessToken()).toBe('a2');
});
