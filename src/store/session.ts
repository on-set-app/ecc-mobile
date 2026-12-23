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
/** Left by builds before B1 (the pre-auth role pick); removed on sign-out. */
const ORPHANED_PRELAUNCH_ROLE_KEY = 'ecc.prelaunch.role';
/**
 * The last profile check's "a profile exists" for the stored account, kept
 * beside the session (same store) so the next launch opens at once from it
 * and checks with the server behind it. Removed on sign-out (and so on
 * account deletion, which signs out) and whenever the server says otherwise.
 */
const PROFILE_CHECK_KEY = 'ecc.profile-check.v1';

/** What is remembered: only a confirmed profile, for one account and type. */
interface RememberedProfile {
  readonly userId: string;
  readonly role: UserRole;
  readonly status: 'present';
}

function parseRememberedProfile(raw: string | null): RememberedProfile | null {
  if (!raw) return null;
  try {
    const value: unknown = JSON.parse(raw);
    if (typeof value !== 'object' || value === null) return null;
    const { userId, role, status } = value as Record<string, unknown>;
    if (typeof userId !== 'string' || typeof role !== 'string' || status !== 'present') return null;
    return { userId, role: role as UserRole, status };
  } catch {
    return null;
  }
}

/** The remembered answer holds for this account only while its type is the same and confirmed. */
function rememberedFor(remembered: RememberedProfile | null, user: TokenPair['user']): boolean {
  return remembered !== null && user.roleConfirmed === true &&
    remembered.userId === user.id && remembered.role === user.role;
}

export type ProfileStatus = 'loading' | 'missing' | 'present' | 'error';

export type SessionState =
  | { status: 'loading' }
  | { status: 'signed-out'; onboarded: boolean }
  | {
      status: 'signed-in';
      pair: TokenPair;
      onboarded: true;
      profileStatus: ProfileStatus;
      /**
       * True while `profileStatus` is the answer remembered from an earlier
       * run and this run's check has not answered yet (the app opened from
       * it). Cleared by the server's answer; the root layout re-runs the
       * gate if that answer overturns it (src/lib/launch-recheck.ts).
       */
      profileRemembered?: boolean;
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

// -----------------------------------------------------------------------------
// Every write of the stored session runs through one queue, in order: each
// reads the state as the writes before it left it, so none builds its pair
// from a state an earlier write (a refresh, a sign-out) has since replaced.
// `clearing` is set the moment a sign-out starts: a write still waiting in
// the queue then does nothing, so no write lands after the session is
// removed.
// -----------------------------------------------------------------------------

let writeQueue: Promise<unknown> = Promise.resolve();
let clearing = false;

function enqueueWrite<T>(work: () => Promise<T>): Promise<T> {
  const run = writeQueue.then(work, work);
  writeQueue = run.catch(() => undefined);
  return run;
}

/** The new pair (and, when it changes, the profile status), or null for "no change". */
export type SessionPairUpdate = { pair: TokenPair; profileStatus?: ProfileStatus } | null;

/**
 * Change the stored session's pair in place (no new sign-in): `update` reads
 * the pair as it is when this write's turn comes, and returns the next one
 * or null. Nothing happens while signed out or signing out. Resolves true
 * when the session changed.
 */
export function updateSessionPair(update: (pair: TokenPair) => SessionPairUpdate): Promise<boolean> {
  return enqueueWrite(async () => {
    if (clearing || state.status !== 'signed-in') return false;
    const before = state.pair;
    const next = update(before);
    if (!next) return false;
    await AsyncStorage.setItem(TOKEN_KEY, JSON.stringify(next.pair));
    // Only queued writes replace the pair, so this holds unless a sign-out
    // has started meanwhile; then the sign-out's own write wins.
    if (clearing || state.status !== 'signed-in' || state.pair !== before) return false;
    state = { ...state, pair: next.pair, profileStatus: next.profileStatus ?? state.profileStatus };
    emit();
    return true;
  });
}

/** Both wizards' saved progress, read for the account before any gate runs. */
async function hydrateOnboarding(userId: string | null): Promise<void> {
  await Promise.all([hydrateTalentOnboarding(userId), hydrateProducerOnboarding(userId)]);
}

export async function hydrateSession(): Promise<void> {
  const [rawPair, rawOnboarded, rawProfile] = await Promise.all([
    AsyncStorage.getItem(TOKEN_KEY),
    AsyncStorage.getItem(ONBOARDED_KEY),
    AsyncStorage.getItem(PROFILE_CHECK_KEY),
  ]);
  const onboarded = rawOnboarded === '1';
  if (rawPair) {
    const pair = parseStoredPair(rawPair);
    if (pair) {
      await hydrateOnboarding(pair.user.id);
      // A profile this account was last seen to have: open from it at once,
      // and check with the server behind it. Else wait for the check, as on
      // a first launch.
      const remembered = rememberedFor(parseRememberedProfile(rawProfile), pair.user);
      state = remembered
        ? { status: 'signed-in', pair, onboarded: true, profileStatus: 'present', profileRemembered: true }
        : { status: 'signed-in', pair, onboarded: true, profileStatus: 'loading' };
      emit();
      void probeProfile();
      return;
    }
    // Unreadable (corrupt, or not a session at all): start signed out.
    await AsyncStorage.removeItem(TOKEN_KEY);
  }
  // Nothing to open: what was remembered for an account is of no use.
  if (rawProfile) await AsyncStorage.removeItem(PROFILE_CHECK_KEY);
  await hydrateOnboarding(null);
  state = { status: 'signed-out', onboarded };
  emit();
}

/** A sign-in, sign-up or any call that answers a new token pair. */
export function setSession(incoming: TokenPair): Promise<void> {
  return enqueueWrite(() => storePair(incoming));
}

/**
 * A pair from a token refresh, made with `usedRefreshToken`: kept only while
 * the session still holds that refresh token. After a sign-out, or once
 * another call has replaced the session, it is dropped (true when kept).
 */
export function setRefreshedSession(incoming: TokenPair, usedRefreshToken: string): Promise<boolean> {
  return enqueueWrite(async () => {
    if (clearing || state.status !== 'signed-in' || state.pair.refreshToken !== usedRefreshToken) return false;
    await storePair(incoming);
    return true;
  });
}

async function storePair(incoming: TokenPair): Promise<void> {
  const previous = state;
  // A name saved only on this device outlives the server's null (stored-pair.ts).
  const pair = mergeIncomingPair(previous.status === 'signed-in' ? previous.pair : null, incoming);
  const sameUser = previous.status === 'signed-in' && previous.pair.user.id === pair.user.id;
  if (!sameUser) await hydrateOnboarding(pair.user.id);
  // B1: a new pair for the same account after its type was chosen (POST
  // /auth/account-type) must probe again: the probe of a typeless account
  // answered 'missing' without asking.
  const sameType =
    sameUser &&
    previous.pair.user.role === pair.user.role &&
    previous.pair.user.roleConfirmed === pair.user.roleConfirmed;
  // Memory first, then the same pair is saved (writes are queued, so a
  // later write such as setSessionUser always reads this pair).
  state = sameType
    ? {
        status: 'signed-in', pair, onboarded: true,
        profileStatus: previous.profileStatus,
        // A token refresh before the launch check answers keeps it pending.
        ...(previous.profileRemembered ? { profileRemembered: true } : null),
      }
    : { status: 'signed-in', pair, onboarded: true, profileStatus: 'loading' };
  emit();
  await AsyncStorage.setItem(TOKEN_KEY, JSON.stringify(pair));
  await AsyncStorage.setItem(ONBOARDED_KEY, '1');
  // Token rotation must not launch a second probe or overwrite its result.
  if (!sameType) void probeProfile();
}

export function clearSession(options: { resetOnboarding?: boolean } = {}): Promise<void> {
  clearing = true;
  return enqueueWrite(async () => {
    try {
      await removeSession(options);
    } finally {
      clearing = false;
    }
  });
}

async function removeSession(options: { resetOnboarding?: boolean }): Promise<void> {
  ++profileProbeVersion;
  clearTalentOnboarding();
  // The producer's "verification step still to answer" marker goes with them.
  clearProducerOnboarding();
  await hydrateOnboarding(null);
  await AsyncStorage.removeItem(TOKEN_KEY);
  // The last profile check goes with the session it was for.
  await AsyncStorage.removeItem(PROFILE_CHECK_KEY);
  await AsyncStorage.removeItem(ORPHANED_PRELAUNCH_ROLE_KEY);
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
    updateProfileStatus('present');
  }
}

/**
 * Change fields of the stored session's account without a new token pair:
 * the name step's name (the root gate reads `fullName` to reopen the step
 * after a restart, accountHasNoName), `emailVerified` after the code was
 * entered, or the account as GET /me describes it.
 */
export async function setSessionUser(patch: Partial<TokenPair['user']>): Promise<void> {
  await updateSessionPair((pair) => ({ pair: { ...pair, user: { ...pair.user, ...patch } } }));
}

export async function setSessionFullName(fullName: string | null): Promise<void> {
  await setSessionUser({ fullName });
}

/**
 * B1: the server answered 403 ACCOUNT_TYPE_REQUIRED, so the account has no
 * type whatever the stored session says (another device's sign-up, a
 * session stored before the type was dropped). The gate then opens Choose
 * your account (src/lib/account-type-required.ts). `refusedAccessToken` is
 * the token the refused request carried: a refusal made with an older token
 * (the type was chosen since) changes nothing. True when the session changed.
 */
export function markAccountTypeRequired(refusedAccessToken?: string | null): Promise<boolean> {
  return updateSessionPair((pair) => {
    if (!pair.user.roleConfirmed) return null;
    if (refusedAccessToken && pair.accessToken !== refusedAccessToken) return null;
    ++profileProbeVersion;
    void forgetProfile();
    return { pair: { ...pair, user: { ...pair.user, roleConfirmed: false } }, profileStatus: 'missing' };
  });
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
    // Opened from a remembered profile: a check that could not answer (a
    // timeout, offline, the server) is no reason to take the app away; the
    // next launch checks again. Any real answer replaces it.
    if (next === 'error' && state.profileRemembered) return;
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
  const { profileRemembered: _remembered, ...signedIn } = state;
  state = { ...signedIn, profileStatus: next };
  emit();
  // Remember a confirmed profile for the next launch; forget anything else.
  if (next === 'present') void rememberProfile(state.pair.user);
  else if (next === 'missing') void forgetProfile();
}

/** Queued with the session's writes, so none lands after a sign-out removed it. */
function rememberProfile(user: TokenPair['user']): Promise<void> {
  return enqueueWrite(async () => {
    if (clearing || state.status !== 'signed-in' || state.pair.user.id !== user.id) return;
    if (!user.roleConfirmed) return;
    const value: RememberedProfile = { userId: user.id, role: user.role, status: 'present' };
    await AsyncStorage.setItem(PROFILE_CHECK_KEY, JSON.stringify(value));
  });
}

function forgetProfile(): Promise<void> {
  return enqueueWrite(() => AsyncStorage.removeItem(PROFILE_CHECK_KEY));
}

export function useSession(): SessionState {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}

/** The current status, outside React (the launch latch in src/lib/intro.ts). */
export function getSessionStatus(): SessionState['status'] {
  return state.status;
}

/**
 * Listen for every session change, outside React (a push tap's read mark
 * waits here for the session to load: src/lib/notification-sync.ts).
 * Returns the unsubscribe.
 */
export function subscribeSession(listener: () => void): () => void {
  return subscribe(listener);
}

/** The signed-in user's id, or null while loading or signed out. */
export function getSessionUserId(): string | null {
  return state.status === 'signed-in' ? state.pair.user.id : null;
}

export function getAccessToken(): string | null {
  return state.status === 'signed-in' ? state.pair.accessToken : null;
}

export function getRefreshToken(): string | null {
  return state.status === 'signed-in' ? state.pair.refreshToken : null;
}
