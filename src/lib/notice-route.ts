import { Roles } from '../shared/enums';
import { homeHrefForRole } from './route-access';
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
// =============================================================================

/**
 * The talent Calendar screen, removed 2026-12-12. It was talent-only, so a
 * notice that pointed at it opens the talent's Home (Today), which carries
 * the same offers and next shoot; the route guard there sends any other role
 * to its own home.
 */
export const RETIRED_CALENDAR_ROUTE = '/calendar';

const RETIRED_ROUTES: readonly { route: string; landing: string }[] = [
  { route: RETIRED_CALENDAR_ROUTE, landing: homeHrefForRole(Roles.TALENT) },
];

function isRouteOrUnder(route: string, base: string): boolean {
  return route === base || route.startsWith(`${base}/`) || route.startsWith(`${base}?`);
}

function retiredRouteLanding(route: string): string | null {
  for (const retired of RETIRED_ROUTES) {
    if (isRouteOrUnder(route, retired.route)) return retired.landing;
  }
  return null;
}

function statusRouteFor(route: string): string | null {
  for (const status of VERIFICATION_STATUS_ROUTES) {
    if (isRouteOrUnder(route, status)) return status;
  }
  return null;
}

/** The in-app route for a notice's `actionRoute`, or null when it has none. */
export function noticeRoute(actionRoute: unknown): string | null {
  if (typeof actionRoute !== 'string' || actionRoute.length === 0) return null;
  return statusRouteFor(actionRoute) ?? retiredRouteLanding(actionRoute) ?? actionRoute;
}

/** Push tap: `data` is the notification's untyped data payload. */
export function pushTapRoute(data: unknown): string | null {
  if (typeof data !== 'object' || data === null) return null;
  return noticeRoute((data as { actionRoute?: unknown }).actionRoute);
}

/** Bell row: a NotificationView (only its `actionRoute` is read). */
export function bellRowRoute(notification: { actionRoute: string | null }): string | null {
  return noticeRoute(notification.actionRoute);
}
