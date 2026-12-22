import { AUTH_ROUTES } from './auth-routes';
import { SIGNED_IN_GATE_HREF, type SessionStatus } from './route-access';

// =============================================================================
// Who may see the /auth screens (app/auth/_layout.tsx). Pure, so jest reaches
// every branch.
//   * Signed out: every screen.
//   * Signed in on arrival (a deep link, a restart): the root gate, except
//     the name step, for an account with no name yet (the gate itself sends
//     such a session there); one with a name goes to the gate, so a deep
//     link cannot reopen the step. Forgot password and Reset password are
//     open to a signed-in account too: Privacy & security → Change password
//     runs the same B1 reset-code flow (an old reset link lands there as
//     well, saying why).
// The status is latched on arrival: signing in on these screens does not
// redirect, completion navigates away itself.
// =============================================================================

/** The /auth screen being opened, by its last route segment. */
export type AuthStackScreen = 'name' | 'password' | 'other';

const lastSegmentOf = (route: string) => route.split('/').pop();
const NAME_SEGMENT = lastSegmentOf(AUTH_ROUTES.Name);
const PASSWORD_SEGMENTS: readonly (string | undefined)[] = [
  lastSegmentOf(AUTH_ROUTES.Forgot),
  lastSegmentOf(AUTH_ROUTES.ResetPassword),
];

export function authStackScreen(lastSegment: string | undefined): AuthStackScreen {
  if (lastSegment === undefined) return 'other';
  if (lastSegment === NAME_SEGMENT) return 'name';
  return PASSWORD_SEGMENTS.includes(lastSegment) ? 'password' : 'other';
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
  if (screen === 'password') return { kind: 'allow' };
  return { kind: 'redirect', href: SIGNED_IN_GATE_HREF };
}
