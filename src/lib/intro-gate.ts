import { SIGNED_OUT_HREF, type SessionStatus } from './route-access';

// =============================================================================
// Intro gate — where a signed-out launch lands (round 4, E1).
// -----------------------------------------------------------------------------
// First launch, signed out: the intro photos (/intro), then the entry screen
// with the Sign up / Sign in choice (/welcome). Skip and Get Started mark the
// intro seen (src/lib/intro.ts), and from then on a signed-out launch goes
// straight to the entry. A signed-in session never reaches this decision: the
// root gate (app/index.tsx) only asks it for a signed-out one.
//
// The intro is only for a launch that was signed out from the start. A
// session lost on the way (a 401 the refresh cannot fix, at launch or later)
// is a sign-in to redo: the entry screen, never the photos.
//
// The gate used to skip the intro on any device that had signed in before
// (the session's legacy `onboarded` flag, and sign-ins writing the seen
// flag), so a phone that had ever signed in never showed it. Now only the
// intro's own flag and this launch decide. Pure: no React, no storage.
// =============================================================================

export const INTRO_ROUTE = '/intro';

/**
 * Where Skip and Get Started go, and where the gate sends a signed-out user
 * who has already seen the intro, or who lost a session: the signed-out entry
 * screen (the Sign up / Sign in choice).
 */
export const INTRO_NEXT_ROUTE = SIGNED_OUT_HREF;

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

export interface SignedOutEntryInput {
  /** The intro was dismissed on this device (`isIntroSeen()`). */
  introSeen: boolean;
  /** The session hydrated signed out and has not been signed in since. */
  signedOutSinceLaunch: boolean;
}

/** Where the gate sends a signed-out user: the intro first, once, on a signed-out launch. */
export function signedOutEntryRoute({
  introSeen,
  signedOutSinceLaunch,
}: SignedOutEntryInput): string {
  return signedOutSinceLaunch && !introSeen ? INTRO_ROUTE : INTRO_NEXT_ROUTE;
}
