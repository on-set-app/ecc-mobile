import AsyncStorage from '@react-native-async-storage/async-storage';

import { nextSignedOutSinceLaunch } from './intro-gate';
import type { SessionStatus } from './route-access';

// =============================================================================
// Welcome's photo slides (B1; round 4, E1) — the "seen" flag.
// -----------------------------------------------------------------------------
// Welcome opens on slide 1 for a signed-out user on the first launch, until
// Skip, Get started or Sign in (app/welcome.tsx). Signing in does not set it,
// and it is never cleared: signing out does not bring slide 1 back once
// dismissed. Which slide Welcome opens on is decided in intro-gate.ts.
//
// The gate (app/index.tsx) decides during render, so the flag is also held
// in memory: hydrated behind the splash with the session, flipped at once by
// markIntroSeen. Everything here is free of React so it is testable in node.
// =============================================================================

/**
 * v3 (2026-12-22): the slides were redrawn to the design (new photos, the
 * frosted panel), so every phone sees them once more from slide 1 on its
 * next signed-out launch, whatever it dismissed before.
 * v2 (2026-12-17): v1 was also written by every sign-in, so on a phone that
 * had signed in it was set without the photos ever showing.
 */
export const INTRO_STORAGE_KEY = 'ecc.intro.seen.v3';
export const INTRO_SEEN_VALUE = '1';

/** Earlier versions of the flag: ignored, and removed at start-up. */
export const RETIRED_INTRO_STORAGE_KEYS = ['ecc.intro.seen.v1', 'ecc.intro.seen.v2'] as const;

/** The storage calls this needs; AsyncStorage fits. */
export interface IntroStorage {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
}

let seenInMemory = false;

/** Whether the intro was skipped or finished on this device. */
export async function hasSeenIntro(storage: IntroStorage = AsyncStorage): Promise<boolean> {
  try {
    return (await storage.getItem(INTRO_STORAGE_KEY)) === INTRO_SEEN_VALUE;
  } catch {
    // Unreadable storage: show the photos again rather than guess.
    return false;
  }
}

export async function markIntroSeen(storage: IntroStorage = AsyncStorage): Promise<void> {
  // In memory first: the gate must not bounce back to the intro while the
  // write is in flight, or if it fails.
  seenInMemory = true;
  try {
    await storage.setItem(INTRO_STORAGE_KEY, INTRO_SEEN_VALUE);
  } catch {
    // Best-effort: worst case the photos show once more on the next launch.
  }
}

/**
 * Load the flag once at start-up, before the gate first renders, and drop
 * the retired versions of it.
 */
export async function hydrateIntroSeen(storage: IntroStorage = AsyncStorage): Promise<void> {
  const stored = await hasSeenIntro(storage);
  seenInMemory = seenInMemory || stored;
  await removeRetiredIntroKeys(storage);
}

async function removeRetiredIntroKeys(storage: IntroStorage): Promise<void> {
  for (const key of RETIRED_INTRO_STORAGE_KEYS) {
    try {
      await storage.removeItem(key);
    } catch {
      // Best-effort: a leftover key is never read.
    }
  }
}

/** The hydrated flag, readable during render. */
export function isIntroSeen(): boolean {
  return seenInMemory;
}

// Whether this run started signed out and has stayed so (intro-gate.ts):
// fed the hydrated session status, then every change, by app/_layout.tsx.
let signedOutLatch: boolean | null = null;

/** Feed the latch one session status. */
export function noteSessionStatus(status: SessionStatus): void {
  signedOutLatch = nextSignedOutSinceLaunch(signedOutLatch, status);
}

/** The session hydrated signed out and has not been signed in since. */
export function isSignedOutSinceLaunch(): boolean {
  return signedOutLatch === true;
}

export function resetIntroSeenForTests(): void {
  seenInMemory = false;
  signedOutLatch = null;
}
