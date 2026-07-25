# Notifications

**Route:** `/notifications` · **File:** `app/notifications/index.tsx`
**Who sees it:** Any signed-in user — merged feed for talent + producer (API filters by userId server-side).

## Purpose
Single notification feed. Tapping a row marks it read (optimistically) and deep-links to the row's `actionRoute`.

## Entry points
- Bell icon in tab headers (a11y label "Notifications").

## UI structure
- Header row: back ("Back", `safeBack` → `/(tabs)/explore`) + "Mark all read" accent link (only when ≥1 unread).
- Title "Notifications" (display) + "{{count}} unread" subtitle when applicable.
- ScrollView with pull-to-refresh; rows are solid Surface cards: 8pt gold unread dot, title (weight 600 when unread), 2-line body, relative timestamp ("Just now"/"5m ago"/"3h ago"/"2d ago", then short date; Arabic variants inline), forward chevron.

## States
- Loading spinner; error (first load only): "Couldn't load notifications." + message + "Try again" button that re-enters loading and refetches.
- Empty: card "No notifications yet" / "Updates on your applications and bookings will show up here."
- After first success, focus-refresh errors are swallowed (`hasLoadedRef`).

## Actions & navigation out
- Load: `GET /notifications/me?limit=50` on focus + pull-to-refresh.
- Row tap: optimistic read flip (dot disappears, unread count decrements) then `POST /notifications/:id/read`; on failure silently refetches canonical state. Then `router.push(n.actionRoute)` if set (e.g. `/applications/:id`, `/bookings/:id`).
- Mark all: `POST /notifications/me/read-all` with optimistic full flip; failure → server-error toast "Couldn't mark all as read."

## Notes
- Unread state is also exposed to screen readers via the row a11y label ("Unread. {title}. {body}").
- Only 50 newest are fetched; no pagination on this screen.
