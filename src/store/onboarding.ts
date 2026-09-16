import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';

import {
  EMPTY_BASICS_DRAFT,
  parseProgress,
  serialiseProgress,
  type TalentBasicsDraft,
  type TalentOnboardingProgress,
} from '../lib/onboarding-progress';

// =============================================================================
// Talent onboarding store (T-05).
// -----------------------------------------------------------------------------
// Shaped like `session.ts` rather than read with an effect, because
// `app/index.tsx` decides where to send the user during render and cannot
// wait on a promise. Hydrated once at app start next to the session, so by
// the time any gate runs the answer is already here.
// =============================================================================

const KEY = 'ecc.onboarding.talent.v1';

/** The wizard's step list length — see app/talent-onboarding.tsx. */
export const TALENT_ONBOARDING_STEPS = 3;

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

export async function hydrateTalentOnboarding(): Promise<void> {
  try {
    state = parseProgress(await AsyncStorage.getItem(KEY), TALENT_ONBOARDING_STEPS);
  } catch {
    // A storage read that throws (rare, but possible on a wiped profile)
    // means "no saved progress", not "block the app".
    state = null;
  }
  hydrated = true;
  emit();
}

/** Whether the store has been read yet — gates gates that must not guess. */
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
  step: number;
  basics?: TalentBasicsDraft;
}): void {
  state = {
    step: next.step,
    basics: next.basics ?? state?.basics ?? EMPTY_BASICS_DRAFT,
  };
  emit();
  void AsyncStorage.setItem(KEY, serialiseProgress(state)).catch(() => undefined);
}

/** Onboarding is over — nothing left to resume. */
export function clearTalentOnboarding(): void {
  state = null;
  emit();
  void AsyncStorage.removeItem(KEY).catch(() => undefined);
}
