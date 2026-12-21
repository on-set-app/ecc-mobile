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
import { clearEmailVerifyOffer } from './email-verify-offer';
import { clearProducerOnboarding, hydrateProducerOnboarding } from './producer-onboarding';
import { mergeIncomingPair, parseStoredPair } from './stored-pair';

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
  await AsyncStorage.setItem(TOKEN_KEY, JSON.stringify(pair));
  await AsyncStorage.setItem(ONBOARDED_KEY, '1');
  const sameUser = previous.status === 'signed-in' && previous.pair.user.id === pair.user.id;
  if (!sameUser) await hydrateOnboarding(pair.user.id);
  // B1: a new pair for the same account after its type was chosen (POST
  // /auth/account-type) must probe again: the probe of a typeless account
  // answered 'missing' without asking.
  const sameType =
    sameUser &&
    previous.pair.user.role === pair.user.role &&
    previous.pair.user.roleConfirmed === pair.user.roleConfirmed;
  state = {
    status: 'signed-in', pair, onboarded: true,
    profileStatus: sameType ? previous.profileStatus : 'loading',
  };
  emit();
  // Token rotation must not launch a second probe or overwrite its result.
  if (!sameType) void probeProfile();
}

export async function clearSession(options: { resetOnboarding?: boolean } = {}): Promise<void> {
  ++profileProbeVersion;
  clearTalentOnboarding();
  // The producer's "verification step still to answer" marker goes with them.
  clearProducerOnboarding();
  await hydrateOnboarding(null);
  await AsyncStorage.removeItem(TOKEN_KEY);
  // "Verify your email" is offered to the account that signed up here only.
  await clearEmailVerifyOffer();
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
 * Change fields of the stored session's account without a new token pair:
 * the name step's name (the root gate reads `fullName` to reopen the step
 * after a restart, accountHasNoName), `emailVerified` after the code was
 * entered, or the account as GET /me describes it.
 */
export async function setSessionUser(patch: Partial<TokenPair['user']>): Promise<void> {
  if (state.status !== 'signed-in') return;
  const pair: TokenPair = { ...state.pair, user: { ...state.pair.user, ...patch } };
  await AsyncStorage.setItem(TOKEN_KEY, JSON.stringify(pair));
  state = { ...state, pair };
  emit();
}

export async function setSessionFullName(fullName: string | null): Promise<void> {
  await setSessionUser({ fullName });
}

/**
 * B1: the server answered 403 ACCOUNT_TYPE_REQUIRED, so the account has no
 * type whatever the stored session says (another device's sign-up, a
 * session stored before the type was dropped). The gate then opens Choose
 * your account (src/lib/account-type-required.ts).
 */
export async function markAccountTypeRequired(): Promise<void> {
  if (state.status !== 'signed-in' || !state.pair.user.roleConfirmed) return;
  ++profileProbeVersion;
  const pair: TokenPair = { ...state.pair, user: { ...state.pair.user, roleConfirmed: false } };
  await AsyncStorage.setItem(TOKEN_KEY, JSON.stringify(pair));
  state = { ...state, pair, profileStatus: 'missing' };
  emit();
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
