import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';

import { ApiError, apiRequest } from '../lib/api';
import { clearLegacyTakes } from '../lib/legacy-takes-device';
import { clearReturnPath } from '../lib/return-path';
import type { TokenPair } from '../shared/dto/auth';
import { Roles, type UserRole } from '../shared/enums';
import { clearSyncedLocale } from '../lib/locale-preference';
import { clearFunnel } from './funnel';
import { clearTalentOnboarding, hydrateTalentOnboarding } from './onboarding';
import { clearPrelaunchRole } from './prelaunchRole';
import { clearProducerOnboarding, hydrateProducerOnboarding } from './producer-onboarding';
import type { PlanView } from '../shared/dto/plan';
import { mergeIncomingPair, pairWithPlan, parseStoredPair } from './stored-pair';

const TOKEN_KEY = 'ecc.session.v1';
const ONBOARDED_KEY = 'ecc.onboarded.v1';

export type ProfileStatus = 'loading' | 'missing' | 'present' | 'error';

export type SessionState =
  | { status: 'loading' }
  | { status: 'signed-out'; onboarded: boolean }
  | {
      status: 'signed-in';
      pair: TokenPair;
      onboarded: true;
      profileStatus: ProfileStatus;
    };

let state: SessionState = { status: 'loading' };
let profileProbeVersion = 0;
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

function getSnapshot(): SessionState {
  return state;
}

/** Both wizards' saved progress, read for the account before any gate runs. */
async function hydrateOnboarding(userId: string | null): Promise<void> {
  await Promise.all([hydrateTalentOnboarding(userId), hydrateProducerOnboarding(userId)]);
}

export async function hydrateSession(): Promise<void> {
  const [rawPair, rawOnboarded] = await Promise.all([
    AsyncStorage.getItem(TOKEN_KEY),
    AsyncStorage.getItem(ONBOARDED_KEY),
  ]);
  const onboarded = rawOnboarded === '1';
  if (rawPair) {
    const pair = parseStoredPair(rawPair);
    if (pair) {
      await hydrateOnboarding(pair.user.id);
      state = { status: 'signed-in', pair, onboarded: true, profileStatus: 'loading' };
      emit();
      void probeProfile();
      return;
    }
    // Unreadable (corrupt, or not a session at all): start signed out.
    await AsyncStorage.removeItem(TOKEN_KEY);
  }
  await hydrateOnboarding(null);
  state = { status: 'signed-out', onboarded };
  emit();
}

export async function setSession(incoming: TokenPair): Promise<void> {
  const previous = state;
  // A name saved only on this device outlives the server's null (stored-pair.ts).
  const pair = mergeIncomingPair(previous.status === 'signed-in' ? previous.pair : null, incoming);
  const sameUser = previous.status === 'signed-in' && previous.pair.user.id === pair.user.id;
  if (!sameUser) await hydrateOnboarding(pair.user.id);
  // Memory first, then the same pair is saved: a write that started
  // earlier (setSessionPlan, an older refresh) can never be saved after it.
  state = {
    status: 'signed-in', pair, onboarded: true,
    profileStatus: sameUser ? previous.profileStatus : 'loading',
  };
  emit();
  await AsyncStorage.setItem(TOKEN_KEY, JSON.stringify(pair));
  await AsyncStorage.setItem(ONBOARDED_KEY, '1');
  // Token rotation must not launch a second probe or overwrite its result.
  if (!sameUser) void probeProfile();
}

export async function clearSession(options: { resetOnboarding?: boolean } = {}): Promise<void> {
  ++profileProbeVersion;
  clearTalentOnboarding();
  // The producer's "verification step still to answer" marker goes with them.
  clearProducerOnboarding();
  await hydrateOnboarding(null);
  await AsyncStorage.removeItem(TOKEN_KEY);
  await clearPrelaunchRole();
  // Q2.5: a pending deep-link destination belongs to the session that was
  // bounced to /welcome, not to whoever signs in on this device next.
  clearReturnPath();
  // Phase 3: stale funnel selections (account type, categories, skills,
  // identity) must never leak into the next user's signup on this device.
  await clearFunnel();
  // The next account on this device must get its language synced too.
  await clearSyncedLocale();
  // Old builds left recorded self-tape takes on the device (legacy-takes).
  clearLegacyTakes();
  if (options.resetOnboarding) {
    await AsyncStorage.removeItem(ONBOARDED_KEY);
    state = { status: 'signed-out', onboarded: false };
  } else {
    const rawOnboarded = await AsyncStorage.getItem(ONBOARDED_KEY);
    state = { status: 'signed-out', onboarded: rawOnboarded === '1' };
  }
  emit();
}

export async function markOnboarded(): Promise<void> {
  await AsyncStorage.setItem(ONBOARDED_KEY, '1');
  if (state.status === 'signed-out') {
    state = { status: 'signed-out', onboarded: true };
    emit();
  }
}

export function markProfilePresent(): void {
  ++profileProbeVersion;
  if (state.status === 'signed-in') {
    state = { ...state, profileStatus: 'present' };
    emit();
  }
}

/**
 * Mark the user's role as confirmed in the LOCAL session.
 *
 * Why this exists: the stored pair reflects the account as the server
 * described it when the session began (sign-up or sign-in), so
 * `pair.user.roleConfirmed` is that moment's value. When /role confirms the
 * role later, the local pair must follow even if no new pair is stored.
 * Without this helper, the local pair stays at `roleConfirmed=false` and `app/index.tsx` keeps redirecting to /role.
 * Worse, `probeProfile` short-circuits to 'missing' for unconfirmed
 * roles (line ~106), so the producer/talent onboarding form is shown
 * even when the profile already exists in DB → backend rejects the
 * submit with "profile already exists".
 *
 * Call this right after `setRoleApi` resolves on the client.
 */
export function markRoleConfirmed(role: UserRole): void {
  if (state.status !== 'signed-in') return;
  state = {
    ...state,
    pair: {
      ...state.pair,
      user: { ...state.pair.user, role, roleConfirmed: true },
    },
    // Reset profileStatus so probeProfile re-runs with the now-confirmed
    // role. Without this, profileStatus may already be 'missing' from a
    // pre-confirmation probe and would never recover.
    profileStatus: 'loading',
  };
  emit();
  void probeProfile();
}

/**
 * Record the account's name in the stored session, after the name step saved
 * it: the root gate reads `pair.user.fullName` to reopen the step after a
 * restart (accountHasNoName).
 */
export async function setSessionFullName(fullName: string | null): Promise<void> {
  if (state.status !== 'signed-in') return;
  const pair: TokenPair = { ...state.pair, user: { ...state.pair.user, fullName } };
  await AsyncStorage.setItem(TOKEN_KEY, JSON.stringify(pair));
  state = { ...state, pair };
  emit();
}

/**
 * Record the account's plan in the stored session (contract B4), after
 * GET or PUT /v1/me/plan answered. Ignored for another account than the one
 * signed in when the request was sent.
 */
export async function setSessionPlan(userId: string, view: PlanView): Promise<void> {
  if (state.status !== 'signed-in' || state.pair.user.id !== userId) return;
  const pair = pairWithPlan(state.pair, view);
  if (pair === state.pair) return;
  // State first, from the pair as it is now, then that pair is saved: a
  // token refresh racing this never has its tokens overwritten.
  state = { ...state, pair };
  emit();
  await AsyncStorage.setItem(TOKEN_KEY, JSON.stringify(pair));
}

/** A confirmed 404 from the current account must also correct the gate. */
export function markProfileMissing(userId: string): void {
  if (state.status !== 'signed-in' || state.pair.user.id !== userId) return;
  ++profileProbeVersion;
  updateProfileStatus('missing');
}

export async function refreshProfileStatus(): Promise<void> {
  if (state.status !== 'signed-in') return;
  updateProfileStatus('loading');
  await probeProfile();
}

async function probeProfile(): Promise<void> {
  if (state.status !== 'signed-in') return;
  const { id, role, roleConfirmed } = state.pair.user;
  const version = ++profileProbeVersion;
  const apply = (next: ProfileStatus) => {
    if (version !== profileProbeVersion || state.status !== 'signed-in' ||
        state.pair.user.id !== id || state.pair.user.role !== role) return;
    updateProfileStatus(next);
  };
  if (!roleConfirmed) {
    apply('missing');
    return;
  }
  const path = profileProbePath(role);
  if (!path) {
    apply('present');
    return;
  }
  try {
    await withTimeout(apiRequest(path), PROFILE_PROBE_TIMEOUT_MS);
    apply('present');
  } catch (err) {
    // A timeout, 429 or server error is not evidence that a profile exists.
    // Keep an explicit retry state instead of skipping the required Basics.
    apply(err instanceof ApiError && err.status === 404 ? 'missing' : 'error');
  }
}

/** How long app start waits for the profile check before moving on. */
const PROFILE_PROBE_TIMEOUT_MS = 10_000;

function withTimeout<T>(work: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('timeout')), ms);
    work.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (err: unknown) => {
        clearTimeout(timer);
        reject(err);
      },
    );
  });
}

function profileProbePath(role: UserRole): string | null {
  if (role === Roles.TALENT) return '/talents/me';
  if (role === Roles.PRODUCER) return '/producers/me';
  return null;
}

function updateProfileStatus(next: ProfileStatus): void {
  if (state.status !== 'signed-in') return;
  state = { ...state, profileStatus: next };
  emit();
}

export function useSession(): SessionState {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}

/** The current status, outside React (the launch latch in src/lib/intro.ts). */
export function getSessionStatus(): SessionState['status'] {
  return state.status;
}

export function getAccessToken(): string | null {
  return state.status === 'signed-in' ? state.pair.accessToken : null;
}

export function getRefreshToken(): string | null {
  return state.status === 'signed-in' ? state.pair.refreshToken : null;
}
