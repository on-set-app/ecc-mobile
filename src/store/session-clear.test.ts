// Sign-out must drop every per-user scratch store, so the next account on
// this device starts clean. Here: the unsent self-tape briefs.
// (jest.mock calls below are hoisted above these imports by babel-jest.)
import {
  getTapeDraft,
  initialTapeDraft,
  markTapeDraftSent,
  saveTapeDraft,
} from '../lib/tape-draft-store';
import {
  hydrateProducerOnboarding,
  isProducerOnboardingPending,
  markProducerOnboardingPending,
} from './producer-onboarding';
import { clearSession } from './session';

jest.mock('@react-native-async-storage/async-storage', () => {
  const store = new Map<string, string>();
  return {
    __esModule: true,
    default: {
      getItem: jest.fn(async (k: string) => store.get(k) ?? null),
      setItem: jest.fn(async (k: string, v: string) => {
        store.set(k, v);
      }),
      removeItem: jest.fn(async (k: string) => {
        store.delete(k);
      }),
    },
  };
});
// The real api module resolves a base URL from Expo at import time.
jest.mock('../lib/api', () => ({ ApiError: class extends Error {}, apiRequest: jest.fn() }));

describe('clearSession', () => {
  it('forgets unsent tape drafts and remembered briefs', async () => {
    const draft = { instructions: 'Read scene 4', sides: '', duePreset: 'dueNone' } as const;
    saveTapeDraft('producer-1', 'a1', draft);
    markTapeDraftSent('producer-1', 'a2', draft, 'r1');

    await clearSession();

    expect(getTapeDraft('producer-1', 'a1')).toBeNull();
    expect(
      initialTapeDraft({ ownerId: 'producer-1', applicationId: 'a3', roleId: 'r1' }).instructions,
    ).toBe('');
  });

  it('forgets the producer\'s unanswered verification step', async () => {
    await hydrateProducerOnboarding('producer-1');
    markProducerOnboardingPending('producer-1');

    await clearSession();

    expect(isProducerOnboardingPending()).toBe(false);
    // Signing in again on this device goes home, not back into the wizard.
    await hydrateProducerOnboarding('producer-1');
    expect(isProducerOnboardingPending()).toBe(false);
  });
});
