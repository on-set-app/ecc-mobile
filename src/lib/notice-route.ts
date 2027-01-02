import { NotificationTypes, Roles } from '../shared/enums';
import { INVITE_FRIENDS_ROUTE } from './referral-routes';
import {
  isRetiredTapeNoticeType,
  isRetiredTapeRoute,
  RETIRED_TAPES_ROUTE,
  TALENT_APPLICATIONS_ROUTE,
} from './retired-tape-routes';
import { retiredProfileCompleteRouteLanding, retiredTrustChecksRouteLanding } from './retired-profile-routes';
import { retiredProjectRouteLanding } from './retired-project-routes';
import { ACCOUNT_TAB_HREF, homeHrefForRole } from './route-access';
import { VERIFICATION_STATUS_ROUTES } from './verification-routes';

// =============================================================================
// Notice route — where tapping a notification goes.
// -----------------------------------------------------------------------------
// One rule for both surfaces: the push tap (push-tap-handler.ts) and the bell
// row (app/notifications). The server sends `actionRoute`; this is the pure
// half, free of expo modules so the table of cases is testable.
//
// Verification notices open the STATUS page (SET1-CONTRACT §A3). The server
// sends the bare status route, but anything under it is folded back to it so
// a notice can never drop someone on a submit form with no context.
//
// Retired routes: the backend is not changing and old notices stay in the
// bell, so an `actionRoute` can still name a screen this build no longer has.
// Those are folded to a screen that exists instead of landing on +not-found.
//
// Plans are hidden (Pro will be sold through the app stores later): a notice
// naming /plan or anything under it opens Settings. Share & visibility was
// folded into Privacy & security: /share-visibility opens /privacy.
//
// Self-tapes were removed (retired-tape-routes.ts). A tape notice — any TAPE_*
// type, or any route under /tapes, /tape-requests or /(tabs)/tapes — opens
// the /tapes redirect, which lands on Applications for the viewer's role.
//
// A project's settings, roles list and Dates & location pages were folded
// into the project page and its one Edit project form
// (retired-project-routes.ts): a notice naming one opens where it went.
//
// Saved searches were removed (talents keep Saved roles). A saved-search
// notice — SAVED_SEARCH_MATCH, or its /saved?seg=searches route — and any
// route under /saved-searches open Saved roles.
//
// The trust checks page was retired with the profile redesign: /trust-checks
// opens My profile, and /trust-checks?id=<talent> that talent's profile
// (retired-profile-routes.ts). Complete your profile (/profile-complete)
// was folded into Edit profile: its links open Edit profile.
//
// Tab routes with no tab: the bar is the system's (NativeTabs), which shows
// only the signed-in role's four tabs and sends any other route in
// app/(tabs) to the first tab without drawing it, so the redirect files
// there (/(tabs)/applications, /(tabs)/bookings, /(tabs)/index) never run.
// Their links are rewritten here instead, to the screen the redirect opened
// (RETIRED_TAB_ROUTES).
// =============================================================================

/**
 * The talent Calendar screen, removed 2026-12-12. It was talent-only, so a
 * notice that pointed at it opens the talent's Home (Today), which carries
 * the same offers and next shoot; the route guard there sends any other role
 * to its own home.
 */
export const RETIRED_CALENDAR_ROUTE = '/calendar';

/**
 * The talent Applications tab, retired with the four-tab bar: the list is
 * now My applications, reached from Roles. Its query (?segment=invitations)
 * is kept. The tab route's own redirect no longer runs (NativeTabs shows no
 * route without a tab), so this rewrite is what keeps old links working.
 */
export const RETIRED_APPLICATIONS_TAB_ROUTE = '/(tabs)/applications';

/** Saved roles: where every retired saved-search link and notice lands. */
export const SAVED_ROLES_ROUTE = '/saved';

/**
 * The saved-search sheet (/saved-searches/edit), removed 2026-12-22. The
 * route still redirects (app/saved-searches/*), for links that skip this.
 */
export const RETIRED_SAVED_SEARCHES_ROUTE = '/saved-searches';

/** The Searches segment of Saved, which the saved-search notice opened. */
export const RETIRED_SAVED_SEARCHES_SEGMENT_ROUTE = `${SAVED_ROLES_ROUTE}?seg=searches`;

/**
 * The saved-search alert the backend may still send, and old ones stay in
 * the bell. The app no longer knows it as a type (NotificationTypes).
 */
export const RETIRED_SAVED_SEARCH_NOTICE_TYPE = 'SAVED_SEARCH_MATCH';
/**
 * The plan screens (/plan, /plan/confirm, /plan/updated), retired when plans
 * were hidden. Settings, where the Plan row was, is where they land; the
 * routes themselves still redirect there (app/plan/*), for links that skip
 * this.
 */
export const RETIRED_PLAN_ROUTE = '/plan';
export const RETIRED_PLAN_LANDING = '/settings';
/**
 * Share & visibility (/share-visibility), folded into Privacy & security
 * with the Settings redesign: who can see the profile and what producers
 * see are saved there now. The route still redirects (app/share-visibility.tsx),
 * for links that skip this.
 */
export const RETIRED_SHARE_VISIBILITY_ROUTE = '/share-visibility';
export const PRIVACY_ROUTE = '/privacy';

const RETIRED_ROUTES: readonly { route: string; landing: string; keepQuery?: boolean }[] = [
  { route: RETIRED_CALENDAR_ROUTE, landing: homeHrefForRole(Roles.TALENT) },
  { route: RETIRED_APPLICATIONS_TAB_ROUTE, landing: TALENT_APPLICATIONS_ROUTE, keepQuery: true },
  { route: RETIRED_SAVED_SEARCHES_ROUTE, landing: SAVED_ROLES_ROUTE },
  { route: RETIRED_SAVED_SEARCHES_SEGMENT_ROUTE, landing: SAVED_ROLES_ROUTE },
  { route: RETIRED_PLAN_ROUTE, landing: RETIRED_PLAN_LANDING },
  { route: RETIRED_SHARE_VISIBILITY_ROUTE, landing: PRIVACY_ROUTE },
];

/**
 * Routes of app/(tabs) that are not a tab, matched exactly (a query is kept
 * where noted), so /applications/<id> and /bookings/<id> are untouched.
 *   - /applications (the bare URL of /(tabs)/applications): My applications.
 *   - /(tabs)/bookings and /bookings, the retired producer Bookings tab:
 *     each role's applications, as its redirect did — a talent's My
 *     applications, a producer's Projects. The notice router has no session,
 *     so it opens the role-neutral /tapes redirect, which picks exactly that
 *     (retiredTapeLanding).
 *   - /(tabs)/index and /(tabs), the old address of Me: Me (/(tabs)/me).
 * /(tabs)/applications itself is in RETIRED_ROUTES (it keeps its query).
 */
export const RETIRED_TAB_ROUTES: readonly { route: string; landing: string; keepQuery?: boolean }[] = [
  { route: '/applications', landing: TALENT_APPLICATIONS_ROUTE, keepQuery: true },
  { route: '/(tabs)/bookings', landing: RETIRED_TAPES_ROUTE },
  { route: '/bookings', landing: RETIRED_TAPES_ROUTE },
  { route: '/(tabs)/index', landing: ACCOUNT_TAB_HREF },
  { route: '/(tabs)', landing: ACCOUNT_TAB_HREF },
];

function retiredTabRouteLanding(route: string): string | null {
  const query = route.indexOf('?');
  const path = query >= 0 ? route.slice(0, query) : route;
  const retired = RETIRED_TAB_ROUTES.find((entry) => entry.route === path);
  if (!retired) return null;
  return retired.keepQuery && query >= 0 ? `${retired.landing}${route.slice(query)}` : retired.landing;
}

function isRouteOrUnder(route: string, base: string): boolean {
  return route === base || route.startsWith(`${base}/`) || route.startsWith(`${base}?`);
}

export function retiredRouteLanding(route: string): string | null {
  for (const retired of RETIRED_ROUTES) {
    if (!isRouteOrUnder(route, retired.route)) continue;
    const query = route.indexOf('?');
    return retired.keepQuery && query >= 0 ? `${retired.landing}${route.slice(query)}` : retired.landing;
  }
  return null;
}

function statusRouteFor(route: string): string | null {
  for (const status of VERIFICATION_STATUS_ROUTES) {
    if (isRouteOrUnder(route, status)) return status;
  }
  return null;
}

/**
 * Notices whose screen this build knows by their type, whatever route the
 * server named: REFERRAL_SEAT_EARNED (referral contract §6) opens Invite
 * friends, from a bell row (which has the type) and from a push that carries
 * it. The backend also sends `actionRoute: '/invite-friends'`
 * (INVITE_FRIENDS_ROUTE) on the stored row and in the push data, which a
 * push without the type follows like any other route. The retired
 * SAVED_SEARCH_MATCH opens Saved roles, whatever route it carries.
 */
const TYPE_ROUTES: Readonly<Record<string, string>> = {
  [NotificationTypes.ReferralSeatEarned]: INVITE_FRIENDS_ROUTE,
  [RETIRED_SAVED_SEARCH_NOTICE_TYPE]: SAVED_ROLES_ROUTE,
};

/** The in-app route for a notice's `actionRoute`, or null when it has none. */
export function noticeRoute(actionRoute: unknown, type?: unknown): string | null {
  if (typeof type === 'string' && Object.prototype.hasOwnProperty.call(TYPE_ROUTES, type)) return TYPE_ROUTES[type];
  if (isRetiredTapeNoticeType(type) || isRetiredTapeRoute(actionRoute)) return RETIRED_TAPES_ROUTE;
  if (typeof actionRoute !== 'string' || actionRoute.length === 0) return null;
  return (
    statusRouteFor(actionRoute) ??
    retiredRouteLanding(actionRoute) ??
    retiredTabRouteLanding(actionRoute) ??
    retiredTrustChecksRouteLanding(actionRoute) ??
    retiredProfileCompleteRouteLanding(actionRoute) ??
    retiredProjectRouteLanding(actionRoute) ??
    actionRoute
  );
}

/** Push tap: `data` is the notification's untyped data payload. */
export function pushTapRoute(data: unknown): string | null {
  if (typeof data !== 'object' || data === null) return null;
  const payload = data as { actionRoute?: unknown; type?: unknown; applicationId?: unknown };
  return noticeRoute(payload.actionRoute, payload.type) ?? applicationFallbackRoute(payload.type, payload.applicationId);
}

/**
 * Bell row: a NotificationView (its `actionRoute` and `type`, and for an
 * application-subject notice its `subjectId`, are read).
 */
export function bellRowRoute(notification: {
  actionRoute: string | null;
  type?: string;
  subjectType?: string;
  subjectId?: string;
}): string | null {
  const applicationId = notification.subjectType === 'application' ? notification.subjectId : undefined;
  return (
    noticeRoute(notification.actionRoute, notification.type) ??
    applicationFallbackRoute(notification.type, applicationId)
  );
}

/**
 * Notices that open an application when the server named no route.
 * PRODUCER_BOOKING_CANCELLED (simplification step 2) is sent with
 * `actionRoute: /applications/<id>`; a notice without one still opens the
 * application from the push's `applicationId` or the bell row's subject.
 */
const APPLICATION_FALLBACK_TYPES: ReadonlySet<string> = new Set([NotificationTypes.ProducerBookingCancelled]);

function applicationFallbackRoute(type: unknown, applicationId: unknown): string | null {
  if (typeof type !== 'string' || !APPLICATION_FALLBACK_TYPES.has(type)) return null;
  if (typeof applicationId !== 'string' || applicationId.length === 0) return null;
  return `/applications/${encodeURIComponent(applicationId)}`;
}
