import AsyncStorage from '@react-native-async-storage/async-storage';

import { EMPTY_BASICS_DRAFT, serialiseProgress } from '../lib/onboarding-progress';
import { clearTalentOnboarding, getTalentOnboarding, hydrateTalentOnboarding, saveTalentOnboarding } from './onboarding';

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
  await hydrateTalentOnboarding(null);
  mockStorage.clear();
  jest.clearAllMocks();
});

test('another account never inherits the photo step or personal details', async () => {
  await hydrateTalentOnboarding('first');
  saveTalentOnboarding({ userId: 'first', step: 1, basics: { ...EMPTY_BASICS_DRAFT, displayName: 'First account' } });
  await hydrateTalentOnboarding('second');
  expect(getTalentOnboarding()).toBeNull();
  // An old mounted component cannot write into the new account’s draft.
  saveTalentOnboarding({ userId: 'first', step: 2 });
  expect(getTalentOnboarding()).toBeNull();
  await hydrateTalentOnboarding('first');
  expect(getTalentOnboarding()).toMatchObject({ step: 1, basics: { displayName: 'First account' } });
});

test('unowned legacy drafts cannot skip a new account past Basics', async () => {
  mockStorage.set('ecc.onboarding.talent.v1', serialiseProgress({ step: 2, basics: EMPTY_BASICS_DRAFT }));
  await hydrateTalentOnboarding('new-account');
  expect(getTalentOnboarding()).toBeNull();
  expect(mockStorage.has('ecc.onboarding.talent.v1')).toBe(false);
});

test('Skip clears progress after pending writes so relaunch cannot resume it', async () => {
  await hydrateTalentOnboarding('first');
  saveTalentOnboarding({ userId: 'first', step: 1 });
  clearTalentOnboarding();
  expect(getTalentOnboarding()).toBeNull();
  await hydrateTalentOnboarding('first');
  expect(getTalentOnboarding()).toBeNull();
});

test('a late storage read for a previous account cannot replace the active draft', async () => {
  let resolveRead!: (value: string | null) => void;
  jest.mocked(AsyncStorage.getItem).mockImplementationOnce(() => new Promise((resolve) => { resolveRead = resolve; }));
  const first = hydrateTalentOnboarding('first');
  // Let hydration reach getItem before switching accounts.
  await Promise.resolve();
  await Promise.resolve();
  await hydrateTalentOnboarding('second');
  resolveRead(serialiseProgress({ step: 2, basics: EMPTY_BASICS_DRAFT }));
  await first;
  expect(getTalentOnboarding()).toBeNull();
});
