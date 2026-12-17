import { SIGNED_OUT_HREF } from './route-access';

// =============================================================================
// Intro gate — where a signed-out launch lands (round 4, E1).
// -----------------------------------------------------------------------------
// First launch, signed out: the intro photos (/intro), then the entry screen
// with the Sign up / Sign in choice (/welcome). Skip and Get Started mark the
// intro seen (src/lib/intro.ts), and from then on a signed-out launch goes
// straight to the entry. A signed-in session never reaches this decision: the
// root gate (app/index.tsx) only asks it for a signed-out one.
//
// Only the intro's own flag decides. The gate used to skip the intro on any
// device that had signed in before (the session's legacy `onboarded` flag,
// and sign-ins writing the seen flag), so a phone that had ever signed in
// never showed it. Pure: no React, no storage.
// =============================================================================

export const INTRO_ROUTE = '/intro';

/**
 * Where Skip and Get Started go, and where the gate sends a signed-out user
 * who has already seen the intro: the signed-out entry screen (the Sign up /
 * Sign in choice).
 */
export const INTRO_NEXT_ROUTE = SIGNED_OUT_HREF;

export interface SignedOutEntryInput {
  /** The intro was dismissed on this device (`isIntroSeen()`). */
  introSeen: boolean;
}

/** Where the gate sends a signed-out user: the intro first, once. */
export function signedOutEntryRoute({ introSeen }: SignedOutEntryInput): string {
  return introSeen ? INTRO_NEXT_ROUTE : INTRO_ROUTE;
}
