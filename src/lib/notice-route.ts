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
// =============================================================================

function statusRouteFor(route: string): string | null {
  for (const status of VERIFICATION_STATUS_ROUTES) {
    if (route === status || route.startsWith(`${status}/`) || route.startsWith(`${status}?`)) {
      return status;
    }
  }
  return null;
}

/** The in-app route for a notice's `actionRoute`, or null when it has none. */
export function noticeRoute(actionRoute: unknown): string | null {
  if (typeof actionRoute !== 'string' || actionRoute.length === 0) return null;
  return statusRouteFor(actionRoute) ?? actionRoute;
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
