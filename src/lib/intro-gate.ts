import type { SessionStatus } from './route-access';

// =============================================================================
// Welcome — which photo slide a signed-out user opens on (B1; round 4, E1
// before it, when the photos were their own /intro screen).
// -----------------------------------------------------------------------------
// Every signed-out user lands on Welcome (/welcome): three photo slides, each
// with Get started / Continue and Sign in, and Skip. The first launch that is
// signed out from the start opens on slide 1, until Skip, Get started or
// Sign in marks the slides seen (src/lib/intro.ts). From then on, and after
// any lost or ended session, Welcome opens on the last slide, so Get started
// and Sign in are the first thing shown.
//
// Signing in does not mark the slides seen: a phone that has signed in still
// shows them from slide 1 the first time it launches signed out. Pure: no
// React, no storage.
// =============================================================================

/**
 * The latch behind `signedOutSinceLaunch`, fed every session status:
 * `null` until the session first settles, then whether it settled signed
 * out. A signed-in status ends it for the rest of the run, so a later
 * sign-out (or an expiry) never counts as a signed-out launch.
 */
export function nextSignedOutSinceLaunch(
  latched: boolean | null,
  status: SessionStatus,
): boolean | null {
  if (status === 'signed-in') return false;
  if (latched !== null) return latched;
  return status === 'signed-out' ? true : null;
}

export interface WelcomeOpeningInput {
  /** The slides were dismissed on this device (`isIntroSeen()`). */
  introSeen: boolean;
  /** The session hydrated signed out and has not been signed in since. */
  signedOutSinceLaunch: boolean;
  /** How many slides there are. */
  count: number;
}

/** The slide Welcome opens on: the first, once, on a signed-out launch; else the last. */
export function welcomeOpeningSlide({ introSeen, signedOutSinceLaunch, count }: WelcomeOpeningInput): number {
  return signedOutSinceLaunch && !introSeen ? 0 : Math.max(count - 1, 0);
}
