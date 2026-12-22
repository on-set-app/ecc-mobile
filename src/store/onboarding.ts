import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';

import {
  EMPTY_BASICS_DRAFT,
  parseProgress,
  serialiseProgress,
  type TalentBasicsDraft,
  type TalentOnboardingProgress,
} from '../lib/onboarding-progress';
import { TALENT_SETUP_STEPS } from '../lib/setup-flow';

// =============================================================================
// Talent setup store (T-05): the step and the Basics draft.
// -----------------------------------------------------------------------------
// Shaped like `session.ts` rather than read with an effect, because
// `app/index.tsx` decides where to send the user during render and cannot
// wait on a promise. Hydrated for the account before publishing its session, so by
// the time any gate runs the answer is already here.
// =============================================================================

const KEY_PREFIX = 'ecc.onboarding.talent.v2:';
let ownerId: string | null = null;
let hydrationVersion = 0;
let pendingWrite: Promise<void> = Promise.resolve();

function queueWrite(write: () => Promise<unknown>): void {
  pendingWrite = pendingWrite.then(write).then(() => undefined, () => undefined);
}

/** The setup's step list length (src/lib/setup-flow.ts). */
const TALENT_ONBOARDING_STEPS = TALENT_SETUP_STEPS.length;

let state: TalentOnboardingProgress | null = null;
let hydrated = false;
const listeners = new Set<() => void>();

function emit() {
  for (const l of listeners) l();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot(): TalentOnboardingProgress | null {
  return state;
}

/** Only restore drafts owned by the authenticated account. Legacy unowned
 * drafts are intentionally discarded rather than assigned to the next user. */
export async function hydrateTalentOnboarding(userId: string | null): Promise<void> {
  const version = ++hydrationVersion;
  ownerId = userId;
  state = null;
  hydrated = false;
  emit();
  await pendingWrite;
  let restored: TalentOnboardingProgress | null = null;
  try {
    await AsyncStorage.removeItem('ecc.onboarding.talent.v1');
    if (userId) {
      restored = parseProgress(await AsyncStorage.getItem(KEY_PREFIX + userId), TALENT_ONBOARDING_STEPS);
    }
  } catch {
    // A failed read means no draft, never permission to skip profile creation.
  }
  if (version !== hydrationVersion) return;
  state = restored;
  hydrated = true;
  emit();
}

/** Whether the active account’s store has been read yet. */
export function isTalentOnboardingHydrated(): boolean {
  return hydrated;
}

export function useTalentOnboarding(): TalentOnboardingProgress | null {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}

export function getTalentOnboarding(): TalentOnboardingProgress | null {
  return state;
}

/** Write-through: in-memory first so a re-render never lags the user. */
export function saveTalentOnboarding(next: {
  userId: string;
  step: number;
  basics?: TalentBasicsDraft;
}): void {
  if (!hydrated || next.userId !== ownerId) return;
  state = {
    step: next.step,
    basics: next.basics ?? state?.basics ?? EMPTY_BASICS_DRAFT,
  };
  emit();
  const key = KEY_PREFIX + ownerId;
  const raw = serialiseProgress(state);
  queueWrite(() => AsyncStorage.setItem(key, raw));
}

/** Onboarding is over — nothing left to resume. */
export function clearTalentOnboarding(): void {
  state = null;
  emit();
  if (ownerId) {
    const key = KEY_PREFIX + ownerId;
    queueWrite(() => AsyncStorage.removeItem(key));
  }
}
