import { useEffect, useRef } from 'react';

import type { SessionState } from '../store/session';
import { navTrace } from './nav-trace';
import { SIGNED_IN_GATE_HREF } from './route-access';

// =============================================================================
// Launch re-check — the app opens from the remembered session and profile
// answer (src/store/session.ts) and checks with the server behind it.
// -----------------------------------------------------------------------------
// The root gate (app/index.tsx) has routed by then, so an answer that
// overturns what it routed on must run the gate again:
//   - the remembered profile is gone (404): the gate opens its setup;
//   - the account behind the session is another one: its own gate.
// The rest needs nothing here: a session the server ended (refresh refused)
// is signed out and every screen's guard sends it to Welcome; an account
// with no type (403 ACCOUNT_TYPE_REQUIRED) is re-gated by its own handler
// (app/_layout.tsx); a suspended account reads as before (the server refuses
// only its writes, each with its own message).
// =============================================================================

/** Where to send the person after a session change, or null to stay. */
export function launchRecheckHref(previous: SessionState, next: SessionState): string | null {
  if (previous.status !== 'signed-in' || next.status !== 'signed-in') return null;
  if (previous.pair.user.id !== next.pair.user.id) return SIGNED_IN_GATE_HREF;
  if (previous.profileRemembered && !next.profileRemembered && next.profileStatus === 'missing') {
    return SIGNED_IN_GATE_HREF;
  }
  return null;
}

interface RouterLike {
  canDismiss(): boolean;
  dismissAll(): void;
  replace(href: never): void;
}

/** Watch the session and run the gate again when launchRecheckHref says so. */
export function useLaunchRecheck(session: SessionState, router: RouterLike): void {
  const previous = useRef(session);
  useEffect(() => {
    const href = launchRecheckHref(previous.current, session);
    previous.current = session;
    if (!href) return;
    navTrace('launchRecheck', { href });
    if (router.canDismiss()) router.dismissAll();
    router.replace(href as never);
  }, [session, router]);
}
