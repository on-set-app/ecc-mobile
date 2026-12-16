import AsyncStorage from '@react-native-async-storage/async-storage';

import { SIGNED_OUT_HREF } from './route-access';

// =============================================================================
// Intro photo screens (round 4, E1) — routes and the "seen" flag.
// -----------------------------------------------------------------------------
// The intro is shown to a signed-out user until the first sign-in on this
// device. "Seen" is set by Skip, by Get Started, and by any successful
// sign-in (enterSignedIn), and it is never cleared: signing out does not
// bring the photos back.
//
// The gate (app/index.tsx) decides during render, so the flag is also held
// in memory: hydrated behind the splash with the session, flipped at once by
// markIntroSeen. Everything here is free of React so it is testable in node.
// =============================================================================

export const INTRO_ROUTE = '/intro';

/**
 * Where Skip and Get Started go, and where the gate sends a signed-out user
 * who has already seen the intro: the signed-out entry screen (the Sign up /
 * Sign in choice).
 */
export const INTRO_NEXT_ROUTE = SIGNED_OUT_HREF;

export const INTRO_STORAGE_KEY = 'ecc.intro.seen.v1';
export const INTRO_SEEN_VALUE = '1';

/** The two storage calls this needs; AsyncStorage fits. */
export interface IntroStorage {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
}

let seenInMemory = false;

/** Whether the intro was skipped, finished, or made moot by a sign-in. */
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

/** Load the flag once at start-up, before the gate first renders. */
export async function hydrateIntroSeen(storage: IntroStorage = AsyncStorage): Promise<void> {
  const stored = await hasSeenIntro(storage);
  seenInMemory = seenInMemory || stored;
}

/** The hydrated flag, readable during render. */
export function isIntroSeen(): boolean {
  return seenInMemory;
}

export function resetIntroSeenForTests(): void {
  seenInMemory = false;
}

export interface SignedOutEntryInput {
  /** `isIntroSeen()`. */
  introSeen: boolean;
  /**
   * The session's `onboarded` flag: an account has signed in on this device
   * before. It covers installs that signed in on a build without the intro.
   */
  everSignedIn: boolean;
}

/** Where the gate sends a signed-out user: the intro first, once. */
export function signedOutEntryRoute({ introSeen, everSignedIn }: SignedOutEntryInput): string {
  return introSeen || everSignedIn ? INTRO_NEXT_ROUTE : INTRO_ROUTE;
}
