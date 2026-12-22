import { AUTH_ROUTES } from './auth-routes';
import { SIGNED_IN_GATE_HREF, type SessionStatus } from './route-access';

// =============================================================================
// Who may see the /auth screens (app/auth/_layout.tsx). Pure, so jest reaches
// every branch.
//   * Signed out: every screen.
//   * Signed in on arrival (a deep link, a restart): the root gate, except
//     the name step, for an account with no name yet (the gate itself sends
//     such a session there); one with a name goes to the gate, so a deep
//     link cannot reopen the step. An old reset link (B1: it opens Forgot
//     password) goes to the gate like any other: the signed-in person can
//     change nothing there.
// The status is latched on arrival: signing in on these screens does not
// redirect, completion navigates away itself.
// =============================================================================

/** The /auth screen being opened, by its last route segment. */
export type AuthStackScreen = 'name' | 'other';

const NAME_SEGMENT = AUTH_ROUTES.Name.split('/').pop();

export function authStackScreen(lastSegment: string | undefined): AuthStackScreen {
  return lastSegment !== undefined && lastSegment === NAME_SEGMENT ? 'name' : 'other';
}

export type AuthStackAccess =
  | { kind: 'wait' }
  | { kind: 'allow' }
  | { kind: 'redirect'; href: typeof SIGNED_IN_GATE_HREF };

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
  return { kind: 'redirect', href: SIGNED_IN_GATE_HREF };
}
