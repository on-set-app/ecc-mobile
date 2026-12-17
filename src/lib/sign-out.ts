import { CommonActions, type NavigationAction } from '@react-navigation/native';
import type { useRouter } from 'expo-router';

import { clearSession } from '../store/session';
import { appDeferredCommits } from './deferred-commit';
import { clearReturnPath } from './return-path';
import { SIGNED_IN_GATE_HREF, SIGNED_OUT_HREF } from './route-access';

type AppRouter = ReturnType<typeof useRouter>;

/**
 * End the session and land on the signed-out entry (/welcome: the Sign up /
 * Sign in choice) with nothing signed-in left behind.
 *
 * `router.replace` alone swaps only the top screen: the tabs (and any pushed
 * screen) stayed mounted under the entry, still holding the old account's
 * state. Dismissing the stack first unmounts them.
 */
export async function signOutToWelcome(router: AppRouter): Promise<void> {
  await endSession();
  if (router.canDismiss()) router.dismissAll();
  router.replace(SIGNED_OUT_HREF as never);
}

/**
 * The same sign-out, then a signed-out screen on top of the entry (a reset
 * link opened while signed in: app/auth/_layout.tsx). Back returns to the
 * entry, never to the old account.
 */
export async function signOutThenOpen(router: AppRouter, href: unknown): Promise<void> {
  await signOutToWelcome(router);
  router.push(href as never);
}

async function endSession(): Promise<void> {
  clearReturnPath();
  // Deletes still inside their Undo window were asked for: send them while
  // the session can still authorise them.
  appDeferredCommits.flush();
  await clearSession();
}

/** The root-stack route (app/index.tsx) that sends a fresh session home. */
const SIGNED_IN_GATE_ROUTE = 'index';

/** The navigator state fields a full RESET payload must carry. */
export interface NavigatorStateLike {
  key?: string;
  type?: string;
  routeNames?: readonly string[];
  routeKeySeq?: number;
}

/** The navigator methods this needs; any navigation object fits. */
export interface NavigatorLike {
  getParent(): NavigatorLike | undefined;
  getState(): NavigatorStateLike | undefined;
  dispatch(action: NavigationAction): void;
}

/**
 * The root Stack in app/_layout.tsx: the nearest navigator, walking up, that
 * owns the gate route. expo-router wraps it in one more container (`__root`),
 * so "the outermost navigator" is the wrong target; a reset there names a
 * route it doesn't have and is dropped.
 */
export function rootStack(navigation: NavigatorLike): NavigatorLike | null {
  for (let current: NavigatorLike | undefined = navigation; current; current = current.getParent()) {
    if (current.getState()?.routeNames?.includes(SIGNED_IN_GATE_ROUTE)) return current;
  }
  return null;
}

/**
 * After a successful sign-in, make the gate the only screen in the root
 * stack. The login screens live in their own stack (app/auth/_layout.tsx),
 * so dismissAll from the code screen only emptied that one: Welcome stayed
 * underneath and the back swipe on the first signed-in screen returned to it.
 */
export function enterSignedIn(navigation: NavigatorLike, router: AppRouter): void {
  // Signing in does not mark the intro seen: only Skip and Get Started do
  // (src/lib/intro-gate.ts).
  const root = rootStack(navigation);
  if (!root) {
    // Never expected; still reach the gate rather than strand the user.
    router.replace(SIGNED_IN_GATE_HREF as never);
    return;
  }
  root.dispatch(CommonActions.reset(gateOnlyState(root.getState() ?? {}) as never));
}

/**
 * React Navigation 7.2 drops a partial RESET ("must contain a complete
 * navigation state"), so build the whole state: same navigator, one route.
 */
export function gateOnlyState(state: NavigatorStateLike) {
  const seq = (state.routeKeySeq ?? 0) + 1;
  return {
    key: state.key,
    type: state.type,
    routeNames: state.routeNames,
    routeKeySeq: seq,
    index: 0,
    routes: [{ key: `${SIGNED_IN_GATE_ROUTE}-signed-in-${seq}`, name: SIGNED_IN_GATE_ROUTE }],
    stale: false as const,
  };
}
