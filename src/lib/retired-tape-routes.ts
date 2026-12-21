import { Roles, type UserRole } from '../shared/enums';
import { PRODUCER_PROJECTS_ROUTE } from './producer-onboarding-flow';
import { homeHrefForRole } from './route-access';

// =============================================================================
// Retired self-tape routes — where an old tape link lands now.
// -----------------------------------------------------------------------------
// Self-tapes were removed from the app (2026-12-18). Old links still exist:
// notices in the bell, pushes, shared URLs and round-3 builds name
// /tapes, /tapes/record/:id, /tapes/review/:id, /tape-requests/:id,
// /tape-requests/sides/:id and the old /(tabs)/tapes alias. Each of them now
// opens Applications: the talent's own applications list, or for a producer
// their Projects, where every applicant is reviewed. The decision is here,
// pure and tested; app/tapes/* and app/tape-requests/* only render it.
// =============================================================================

/** The talent's applications list (My applications, reached from Roles). */
export const TALENT_APPLICATIONS_ROUTE = '/my-applications';

/**
 * Where a retired tape link goes, by the signed-in role. A producer has no
 * applications list of their own: applicants are reviewed per project, so
 * their equivalent is Projects (as app/bookings/[id] falls back). Any other
 * account goes to its own home.
 */
export function retiredTapeLanding(role: UserRole | null | undefined): string {
  if (role === Roles.TALENT) return TALENT_APPLICATIONS_ROUTE;
  if (role === Roles.PRODUCER) return PRODUCER_PROJECTS_ROUTE;
  return homeHrefForRole(role);
}

/**
 * The redirect route a notice is sent to. It is role-neutral on purpose:
 * the notice router has no session, so it opens this route and the route
 * (app/tapes/index.tsx) picks the landing with `retiredTapeLanding`.
 */
export const RETIRED_TAPES_ROUTE = '/tapes';

/** The bases every old tape route sat under. */
export const RETIRED_TAPE_ROUTE_BASES: readonly string[] = [
  RETIRED_TAPES_ROUTE,
  '/tape-requests',
  '/(tabs)/tapes',
];

/**
 * Notification types the backend still sends for tapes (TAPE_REQUESTED,
 * TAPE_SUBMITTED, TAPE_DECLINED, TAPE_CANCELLED) and any later TAPE_* type.
 * The app no longer knows them as types; they are matched by prefix.
 */
export const RETIRED_TAPE_NOTICE_TYPE_PREFIX = 'TAPE_';

function isRouteOrUnder(route: string, base: string): boolean {
  return route === base || route.startsWith(`${base}/`) || route.startsWith(`${base}?`);
}

/** True for any route under one of the old tape bases. */
export function isRetiredTapeRoute(route: unknown): boolean {
  if (typeof route !== 'string') return false;
  return RETIRED_TAPE_ROUTE_BASES.some((base) => isRouteOrUnder(route, base));
}

/** True for a tape notification type, known or not. */
export function isRetiredTapeNoticeType(type: unknown): boolean {
  return typeof type === 'string' && type.startsWith(RETIRED_TAPE_NOTICE_TYPE_PREFIX);
}
