import { retiredRouteLanding } from './notice-route';

// =============================================================================
// System path — rewrites an incoming link before the router reads it
// (app/+native-intent.tsx).
// -----------------------------------------------------------------------------
// A retired route whose landing is the same for everyone (/plan → Settings,
// /share-visibility → Privacy & security, /saved-searches → Saved roles) is
// sent straight to that screen. Its redirect file stays for in-app pushes,
// but a link no longer mounts a screen only to replace it: with the system
// tab bar beneath, iOS could be left showing the tab instead of the landing.
// Anything else, and every link whose landing depends on the session (such
// as /tapes), is passed through untouched.
// =============================================================================

const SCHEME = /^([a-z][a-z0-9+.-]*):\/\/([^?#]*)(.*)$/i;

/** The in-app route of a link (`onset://plan`, `https://host/plan`, `/plan`), or null. */
export function linkRoute(path: string): string | null {
  const match = SCHEME.exec(path);
  if (!match) return path.startsWith('/') ? path : null;
  const [, scheme, rest, tail] = match;
  const web = /^https?$/i.test(scheme);
  // A web link's first part is its host; a custom scheme's is the route's first segment.
  const route = web ? rest.slice(rest.indexOf('/') >= 0 ? rest.indexOf('/') : rest.length) : `/${rest}`;
  const query = tail.startsWith('?') ? tail.split('#')[0] : '';
  return `${route || '/'}${query}`;
}

/** The landing for a retired link, or null to leave the link as it is. */
export function redirectedSystemPath(path: string): string | null {
  const route = linkRoute(path);
  if (!route) return null;
  return retiredRouteLanding(route);
}
