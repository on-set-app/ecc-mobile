// =============================================================================
// Return path — "finish signing in and we'll take you where you were going".
// -----------------------------------------------------------------------------
// A signed-out deep link is bounced to /welcome by the route guard. Without
// this the user lands on their home afterwards and has to find the shared
// role, thread or booking again by hand.
//
// It is an in-memory module rather than a route param because the sign-in
// path is four screens long (welcome → signup/login → verify → index) and
// three of them are also reachable on their own; threading a `next` param
// through all of them would mean every one of those screens has to remember
// to forward it. In-memory also means the path dies with the app, which is
// the behaviour we want: a return path is only meaningful for the sign-in
// that started seconds ago.
//
// `app/index.tsx` consumes it once the role/profile gates pass, so a user who
// still has to pick an account type or finish onboarding keeps the
// destination until they are actually able to open it.
// =============================================================================

/** Routes that would bounce straight back here, or re-enter the sign-in flow. */
const NEVER_RETURN_TO = ['/', '/welcome', '/role', '/profile-complete'];

const AUTH_PREFIXES = ['/auth', '/funnel', '/talent-onboarding', '/guardian-setup', '/producer-onboarding'];

/**
 * A return path must be an in-app absolute path. Anything else — an external
 * URL, a protocol-relative `//host` that a browser reads as another origin, or
 * a leg of the sign-in flow itself — is dropped rather than sanitised.
 */
export function isReturnablePath(path: string | null | undefined): path is string {
  if (typeof path !== 'string') return false;
  if (!path.startsWith('/')) return false;
  if (path.startsWith('//')) return false;
  const [pathname] = path.split('?');
  if (NEVER_RETURN_TO.includes(pathname)) return false;
  return !AUTH_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

let pending: string | null = null;

/** Remember where the user was heading. Unusable paths are ignored. */
export function setReturnPath(path: string | null | undefined): void {
  if (!isReturnablePath(path)) return;
  pending = path;
}

/** Read without consuming — for assertions and debugging. */
export function peekReturnPath(): string | null {
  return pending;
}

/**
 * Read and forget. Consuming is the point: the redirect must fire exactly
 * once, or every later visit to `/` would bounce to a stale destination.
 */
export function takeReturnPath(): string | null {
  const path = pending;
  pending = null;
  return path;
}

/**
 * Whether a signed-out bounce should remember the screen. Only for a screen
 * the user reached while already signed out (a deep link, a notification).
 * A screen that was open while signed in and then lost the session (sign-out,
 * expired refresh) is not a destination: remembering it sent the next login,
 * possibly another account, straight to e.g. Settings.
 */
export function shouldRememberReturnPath(input: {
  reason: string | null;
  hadAccess: boolean;
}): boolean {
  return input.reason === 'signed-out' && !input.hadAccess;
}

/** Drop the pending path — on sign-out, so it can't leak into the next user. */
export function clearReturnPath(): void {
  pending = null;
}
