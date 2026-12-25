import { useIsFocused, usePathname, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';

import type { ComponentType } from 'react';

import { Roles, type UserRole } from '../shared/enums';
import { useSession } from '../store/session';
import { setReturnPath, shouldRememberReturnPath } from './return-path';
import { navTrace } from './nav-trace';
import {
  resolveRouteAccess,
  resolveSignedOutScreenAccess,
  sessionStatusOnArrival,
  type RouteAccess,
  type SignedOutScreenAccess,
} from './route-access';

// =============================================================================
// Route guard — the React half of the deep-link gate (Q2.5, T-11, V-08).
// -----------------------------------------------------------------------------
// `resolveRouteAccess` decides; this navigates. Two shapes on purpose:
//
//   useRouteGuard()   for a screen that already has an outer/body split, or
//                     that wants to render its own placeholder while waiting.
//   withRouteGuard()  for the common case — wrap the screen component and it
//                     renders nothing until the session says it may.
//
// Both keep the guard OUTSIDE the guarded component. A conditional early
// return inside a screen would change that screen's hook order between the
// guarded and allowed renders; wrapping means the body mounts once, already
// authorised, with its hooks intact.
// =============================================================================

export interface RouteGuardOptions {
  /** Role this screen belongs to. Omit for "any signed-in user". */
  role?: UserRole;
  /**
   * Where to send the other role. Defaults to their own home; pass a closer
   * equivalent when one exists.
   */
  wrongRoleHref?: string;
}

/**
 * Gate the current screen on the session. Returns the decision so a caller
 * can render a placeholder; the redirect itself is fired from an effect.
 */
export function useRouteGuard(options: RouteGuardOptions = {}): RouteAccess {
  const router = useRouter();
  const pathname = usePathname();
  const session = useSession();
  // Only the screen the user is looking at may redirect. Screens stay
  // mounted under the one on top (the tabs under Welcome after a sign-out),
  // and usePathname changes for all of them, so an unfocused guard used to
  // fire on every navigation and drag the user back to Welcome.
  const isFocused = useIsFocused();

  const access = resolveRouteAccess({
    status: session.status,
    role: session.status === 'signed-in' ? session.pair.user.role : null,
    roleConfirmed:
      session.status === 'signed-in' ? session.pair.user.roleConfirmed : undefined,
    requiredRole: options.role ?? null,
    wrongRoleHref: options.wrongRoleHref ?? null,
  });

  const redirectTo = access.kind === 'redirect' ? access.href : null;
  const reason = access.kind === 'redirect' ? access.reason : null;
  // Set once this mount has been shown to a signed-in user. Recorded in an
  // effect declared before the redirect effect: a sign-out arrives in a later
  // commit than the allowed one, so the flag is already set by then.
  const hadAccessRef = useRef(false);
  const isAllowed = access.kind === 'allow';
  useEffect(() => {
    if (isAllowed) hadAccessRef.current = true;
  }, [isAllowed]);

  useEffect(() => {
    if (!redirectTo || !isFocused) return;
    // Only a signed-out bounce from a screen the user opened while signed
    // out (a deep link) is worth coming back to. The other two reasons mean
    // the screen is not theirs; and a screen that just lost its session
    // (sign-out) must not become the next login's landing page.
    if (shouldRememberReturnPath({ reason, hadAccess: hadAccessRef.current })) {
      setReturnPath(pathname);
    }
    navTrace('guard:redirect', { from: pathname, to: redirectTo, reason });
    router.replace(redirectTo as never);
  }, [redirectTo, reason, pathname, router, isFocused]);

  return access;
}

/**
 * The guard for /welcome: a signed-in user who arrives there (a
 * deep link) is sent to the root gate. The caller renders the `<Redirect>`.
 * A sign-in that happens on the screen does not redirect — completion
 * navigates away itself.
 */
export function useSignedOutScreenGuard(): SignedOutScreenAccess {
  const { status } = useSession();
  const [latched, setLatched] = useState(status);
  const onArrival = sessionStatusOnArrival(latched, status);
  if (onArrival !== latched) setLatched(onArrival);
  return resolveSignedOutScreenAccess(onArrival);
}

/**
 * Wrap a screen so it only ever mounts for a session allowed to see it.
 * Renders nothing while the session resolves or while a redirect is in
 * flight — one frame of blank beats a frame of somebody else's data.
 */
export function withRouteGuard<P extends object>(
  Component: ComponentType<P>,
  options: RouteGuardOptions = {},
): ComponentType<P> {
  function Guarded(props: P) {
    const access = useRouteGuard(options);
    if (access.kind !== 'allow') return null;
    return <Component {...props} />;
  }
  Guarded.displayName = `withRouteGuard(${Component.displayName ?? Component.name ?? 'Screen'})`;
  return Guarded;
}

/** Any signed-in user, either role. */
export function withAuthRoute<P extends object>(Component: ComponentType<P>): ComponentType<P> {
  return withRouteGuard(Component);
}

/** Talent-only screen. Producers land on their own home, or `wrongRoleHref`. */
export function withTalentRoute<P extends object>(
  Component: ComponentType<P>,
  options: Omit<RouteGuardOptions, 'role'> = {},
): ComponentType<P> {
  return withRouteGuard(Component, { ...options, role: Roles.TALENT });
}

/** Producer-only screen. Talents land on their own home, or `wrongRoleHref`. */
export function withProducerRoute<P extends object>(
  Component: ComponentType<P>,
  options: Omit<RouteGuardOptions, 'role'> = {},
): ComponentType<P> {
  return withRouteGuard(Component, { ...options, role: Roles.PRODUCER });
}
