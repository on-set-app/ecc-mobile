import AsyncStorage from '@react-native-async-storage/async-storage';

import {
  PRODUCER_ONBOARDING_PENDING_KEY_PREFIX,
  clearProducerOnboarding,
  hydrateProducerOnboarding,
  isProducerOnboardingPending,
  markProducerOnboardingPending,
} from './producer-onboarding';

const mockStorage = new Map<string, string>();
jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(async (key: string) => mockStorage.get(key) ?? null),
    setItem: jest.fn(async (key: string, value: string) => { mockStorage.set(key, value); }),
    removeItem: jest.fn(async (key: string) => { mockStorage.delete(key); }),
  },
}));

beforeEach(async () => {
  await hydrateProducerOnboarding(null);
  mockStorage.clear();
  jest.clearAllMocks();
});

test('the marker survives a relaunch for the account that set it', async () => {
  await hydrateProducerOnboarding('first');
  expect(isProducerOnboardingPending()).toBe(false);
  markProducerOnboardingPending('first');
  expect(isProducerOnboardingPending()).toBe(true);
  // The app is closed and opened again.
  await hydrateProducerOnboarding('first');
  expect(isProducerOnboardingPending()).toBe(true);
  expect(mockStorage.get(`${PRODUCER_ONBOARDING_PENDING_KEY_PREFIX}first`)).toBe('1');
});

test('another account on the device never inherits it', async () => {
  await hydrateProducerOnboarding('first');
  markProducerOnboardingPending('first');
  await hydrateProducerOnboarding('second');
  expect(isProducerOnboardingPending()).toBe(false);
  // A screen still mounted for the old account cannot mark the new one.
  markProducerOnboardingPending('first');
  expect(isProducerOnboardingPending()).toBe(false);
});

test('Start / Later clears it, after pending writes, so a relaunch goes home', async () => {
  await hydrateProducerOnboarding('first');
  markProducerOnboardingPending('first');
  clearProducerOnboarding();
  expect(isProducerOnboardingPending()).toBe(false);
  await hydrateProducerOnboarding('first');
  expect(isProducerOnboardingPending()).toBe(false);
});

test('nobody signed in: nothing is pending and nothing is written', async () => {
  markProducerOnboardingPending('first');
  expect(isProducerOnboardingPending()).toBe(false);
  expect(AsyncStorage.setItem).not.toHaveBeenCalled();
});

test('a failed read is no marker', async () => {
  jest.mocked(AsyncStorage.getItem).mockRejectedValueOnce(new Error('disk'));
  await hydrateProducerOnboarding('first');
  expect(isProducerOnboardingPending()).toBe(false);
});

test('a late read for a previous account cannot mark the active one', async () => {
  let resolveRead!: (value: string | null) => void;
  jest.mocked(AsyncStorage.getItem).mockImplementationOnce(() => new Promise((resolve) => { resolveRead = resolve; }));
  const first = hydrateProducerOnboarding('first');
  await Promise.resolve();
  await Promise.resolve();
  await hydrateProducerOnboarding('second');
  resolveRead('1');
  await first;
  expect(isProducerOnboardingPending()).toBe(false);
});
