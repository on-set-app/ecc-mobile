import { AUTH_ROUTES } from './auth-routes';
import { SIGNED_IN_GATE_HREF, type SessionStatus } from './route-access';

// =============================================================================
// Who may see the /auth screens (app/auth/_layout.tsx). Pure, so jest reaches
// every branch.
//   * Signed out: every screen.
//   * Signed in on arrival (a deep link, a restart): the root gate, except
//       - the name step, for an account with no name yet (the gate itself
//         sends such a session there); one with a name goes to the gate, so
//         a deep link cannot reopen the step, and
//       - a reset link, which asks first: "You're signed in as …. Sign out to
//         set a new password?" — Sign out ends the session with the app's
//         normal cleanup and opens the reset screen with the token; Cancel
//         goes to the app. A reset never stores its session over a live one.
// The status is latched on arrival: signing in on these screens does not
// redirect, completion navigates away itself.
// =============================================================================

/** The /auth screen being opened, by its last route segment. */
export type AuthStackScreen = 'name' | 'reset' | 'other';

const SCREEN_BY_SEGMENT: Record<string, AuthStackScreen> = {
  [AUTH_ROUTES.Name.split('/').pop() ?? '']: 'name',
  [AUTH_ROUTES.ResetPassword.split('/').pop() ?? '']: 'reset',
};

export function authStackScreen(lastSegment: string | undefined): AuthStackScreen {
  return (lastSegment && SCREEN_BY_SEGMENT[lastSegment]) || 'other';
}

export type AuthStackAccess =
  | { kind: 'wait' }
  | { kind: 'allow' }
  | { kind: 'redirect'; href: typeof SIGNED_IN_GATE_HREF }
  /** Ask before a reset link signs this session out. */
  | { kind: 'confirmResetSignOut' };

export function authStackAccess(input: {
  statusOnArrival: SessionStatus;
  screen: AuthStackScreen;
  /** On arrival, the signed-in account had no name (accountHasNoName). */
  noNameOnArrival: boolean;
}): AuthStackAccess {
  const { statusOnArrival, screen } = input;
  if (statusOnArrival === 'loading') return { kind: 'wait' };
  if (statusOnArrival !== 'signed-in') return { kind: 'allow' };
  if (screen === 'name' && input.noNameOnArrival) return { kind: 'allow' };
  if (screen === 'reset') return { kind: 'confirmResetSignOut' };
  return { kind: 'redirect', href: SIGNED_IN_GATE_HREF };
}

/**
 * The session POST /auth/password/reset answered with: stored only while the
 * device is signed out. Another account signed in meanwhile keeps its session;
 * the new password is saved all the same.
 */
export function resetSessionAction(currentStatus: SessionStatus): 'store' | 'keepCurrent' {
  return currentStatus === 'signed-in' ? 'keepCurrent' : 'store';
}
