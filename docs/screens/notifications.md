# Notifications

**Route:** `/notifications` · **File:** `app/notifications/index.tsx`
**Who sees it:** Any signed-in user — merged feed for talent + producer (API filters by userId server-side).

## Purpose
Single notification feed. Tapping a row marks it read (optimistically) and deep-links to the row's `actionRoute`.

## Entry points
- The bell round button in tab headers (a11y label "Notifications").
- Notice deep links (push taps land on the row's own route, not here).

## UI structure
- Frame: `SettingsPage` (`src/screens/settings/SettingsPage.tsx`) — the header drawn in the page: round Back leading (`safeBack` → `/(tabs)`), title "Notifications", and a round check button trailing, "Mark all read", only while something is unread.
- The notifications-off tip (C2) above the feed while the device permission is off.
- Grouped lists (`ListGroup`, footnote header) under Today / This week / Earlier, newest first.
- Each row: an icon box for what the notice is about (`src/lib/notice-icon.ts`: offers, bookings and shoots a calendar; applicants and invitations people; role matches a film; messages a bubble; checks and decisions a seal; a moderation warning a warning sign; hidden content a struck eye and restored content an eye; reviews a star; a type this build does not know the bell), title (semibold when unread) and a 2-line body (isolated, the server writes them in the account's language), the time and the tally-red unread dot trailing.

## States
- Loading spinner; error (first load only): the headline "Couldn't load notifications.", the error message and "Try again".
- Empty: "No notifications yet" with the role's hint (talent: applications and bookings; producer: projects, applicants and bookings).
- After first success, focus-refresh errors are swallowed (`hasLoadedRef`).

## Actions & navigation out
- Load: `GET /notifications/me?limit=50` on focus + pull-to-refresh.
- Row tap: optimistic read flip (dot disappears, unread count decrements) then `POST /notifications/:id/read`, app badge resynced; on failure silently refetches. Then `router.push(bellRowRoute(n))` when the notice has a route.
- Mark all read: `POST /notifications/me/read-all` with optimistic full flip and the toast "Notifications marked read"; failure → server-error toast "Couldn't mark all as read."

## Notes
- Unread state is also given to screen readers in the row label ("Unread. {title}. {body}. {time}").
- Only the 50 newest are fetched; no pagination on this screen.
- Notification preferences (device permission, tiers) live under Settings → Notifications (`docs/screens/settings.md`).
