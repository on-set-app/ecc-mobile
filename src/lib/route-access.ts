import { Roles, type UserRole } from '../shared/enums';

import { SIGNED_OUT_ENTRY_ROUTE } from './auth-routes';
import { PRODUCER_PROJECTS_ROUTE } from './producer-onboarding-flow';

// =============================================================================
// Route access — the decision half of the deep-link guard (Q2.5, T-11, V-08).
// -----------------------------------------------------------------------------
// Every authed screen used to assume it was reached from inside the app. A
// cold deep link (shared URL, universal link, push tap, browser refresh) went
// straight to the screen body, which fired its own fetch and rendered the raw
// server string — "Missing access token" when signed out (T-11), "Insufficient
// role" when the screen belonged to the other role (V-08).
//
// This module is the pure decision: given the session and what the screen
// requires, do we wait, render, or redirect — and where to. It is deliberately
// free of React and expo-router so the table of cases is testable; the hook in
// route-guard.tsx does the navigating.
// =============================================================================

export type RouteAccessReason = 'signed-out' | 'role-unconfirmed' | 'wrong-role';

export type RouteAccess =
  /** Session (or profile) still resolving — render nothing, decide later. */
  | { kind: 'wait' }
  /** The screen may render its body. */
  | { kind: 'allow' }
  | { kind: 'redirect'; href: string; reason: RouteAccessReason };

export interface RouteAccessInput {
  /** Mirrors `useSession().status`. */
  status: 'loading' | 'signed-out' | 'signed-in';
  /** The signed-in user's role; ignored unless `status` is 'signed-in'. */
  role?: UserRole | null;
  /** `pair.user.roleConfirmed` — false while the account type is unpicked. */
  roleConfirmed?: boolean;
  /** Role this screen belongs to. Omit for "any signed-in user". */
  requiredRole?: UserRole | null;
  /**
   * Where to send a signed-in user who is on the wrong role's screen. Defaults
   * to that user's own home. Screens override it when they have a closer
   * equivalent than that.
   */
  wrongRoleHref?: string | null;
}

/**
 * Signed-out landing: the entry screen with the Sign up / Sign in choice
 * (2026-12-16; it was the email screen in round 4 set 2). The intro photos,
 * shown on the first signed-out launch until Skip or Get Started, come
 * before it (intro-gate.ts).
 */
export const SIGNED_OUT_HREF = SIGNED_OUT_ENTRY_ROUTE;

/** The root gate (app/index.tsx): it sends a session home, to onboarding or to /role. */
export const SIGNED_IN_GATE_HREF = '/';

/** Account-type picker, for a session whose role was never confirmed. */
export const ROLE_PICKER_HREF = '/role';

/** The talent's home: Today, the first tab of the talent bar. */
export const TALENT_HOME_HREF = '/(tabs)/hub';

/** The producer's home: Projects, the first tab of the producer bar. */
export const PRODUCER_HOME_HREF = PRODUCER_PROJECTS_ROUTE;

/**
 * The Account / Profile tab: the one tab both roles have. It is where a
 * session with neither role lands (no such account can sign in to the app
 * today), because the two homes above are role-guarded and would bounce it.
 */
export const ACCOUNT_TAB_HREF = '/(tabs)/me';

/** Where `app/index.tsx` drops each role once every gate is satisfied. */
export function homeHrefForRole(role: UserRole | null | undefined): string {
  // Each role lands on the first tab of its own bar. Keeping this in one
  // place means a guard redirect and the post-login redirect can never
  // disagree about where a role lives. (Producers landed on Me until
  // 2026-12-16, a leftover from when Me was their only surface.)
  if (role === Roles.TALENT) return TALENT_HOME_HREF;
  if (role === Roles.PRODUCER) return PRODUCER_HOME_HREF;
  return ACCOUNT_TAB_HREF;
}

export function resolveRouteAccess(input: RouteAccessInput): RouteAccess {
  if (input.status === 'loading') return { kind: 'wait' };

  if (input.status === 'signed-out') {
    return { kind: 'redirect', href: SIGNED_OUT_HREF, reason: 'signed-out' };
  }

  // A session whose account type was never confirmed has no role-shaped home
  // to land on, so every authed screen defers to the picker — the same gate
  // `app/index.tsx` applies, now also in front of deep links that skip it.
  if (input.roleConfirmed === false) {
    return { kind: 'redirect', href: ROLE_PICKER_HREF, reason: 'role-unconfirmed' };
  }

  const required = input.requiredRole;
  if (required && input.role !== required) {
    return {
      kind: 'redirect',
      href: input.wrongRoleHref ?? homeHrefForRole(input.role),
      reason: 'wrong-role',
    };
  }

  return { kind: 'allow' };
}

// -----------------------------------------------------------------------------
// The signed-out screens (/intro, /welcome, /auth/*) — the mirror-image guard.
// -----------------------------------------------------------------------------
// A signed-in user reaching them by deep link goes to the root gate. The
// decision uses the session as it was when the screen was reached, not as it is now: signing in ON these screens is how they
// end, and completion leaves by itself (enterSignedIn) — a redirect fired by
// the session flipping would race it.
// -----------------------------------------------------------------------------

export type SessionStatus = RouteAccessInput['status'];

/** The first settled status a mount saw; later changes do not move it. */
export function sessionStatusOnArrival(latched: SessionStatus, current: SessionStatus): SessionStatus {
  return latched === 'loading' ? current : latched;
}

export type SignedOutScreenAccess =
  | { kind: 'wait' }
  | { kind: 'allow' }
  | { kind: 'redirect'; href: typeof SIGNED_IN_GATE_HREF };

export function resolveSignedOutScreenAccess(statusOnArrival: SessionStatus): SignedOutScreenAccess {
  if (statusOnArrival === 'loading') return { kind: 'wait' };
  if (statusOnArrival === 'signed-in') return { kind: 'redirect', href: SIGNED_IN_GATE_HREF };
  return { kind: 'allow' };
}
