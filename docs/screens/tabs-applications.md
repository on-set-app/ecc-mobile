# My applications (talent inbox)

**Route:** `/my-applications` · **File:** `app/my-applications/index.tsx`
**Who sees it:** signed-in talent. A pushed screen: Back returns to Roles (or lands there on a cold start).

## Purpose
Talent inbox behind a 2-way `Segment` control: Applications (paginated) and Invitations (invite-to-apply cards).

## Entry points
- "My applications" on the Roles tab
- Today's invitations row (`?segment=invitations`)
- The retired `/(tabs)/applications` route, which redirects here (stored notification routes are folded here in `src/lib/notice-route.ts`)

## UI structure
- Header: "My applications" (display) + subtitle "Tap any to revisit the role." (applications segment, non-empty only) + `NotificationBell`
- `Segment`: "Applications" / "Invitations" — each label suffixed with "(N)" when count > 0
- One `FlatList` renders the active segment's rows:
  - **ApplicationRow**: uppercase project title, role title, status `Tag` (Submitted / Shortlisted / Not selected / Booked / Withdrawn via `applicationStatusTone`), plus a "View booking" accent cue when BOOKED with `activeBookingId`
  - **InvitationCard**: producer name (+ "Verified" tag), relative timestamp, role title + uppercase project title, optional quoted note, buttons "View role" (primary) and "Decline" (ghost)
- Footer spinner while paginating (applications segment only)

## States
- Loading/idle: centered spinner (applications fetch drives it)
- Error (first load only): "Couldn't load applications." + message + "Try again"
- Empty per segment: applications — "You haven't applied to any roles yet." + "Open castings" button; invitations — "No invitations right now."
- Pull-to-refresh refreshes both slices

## Actions & navigation out
- Refresh → `listOwnApplications({ limit: 20 })` (GET /v1/applications/me) + `listMyInvitations()` in parallel; paginate → `listOwnApplications({ cursor })`
- Tap application row → `/bookings/[id]` if BOOKED with `activeBookingId`, else `/roles/[id]` (with `projectId`)
- Invitation "View role" → `/roles/[id]` (applying there resolves the invite server-side — acceptance is implicit)
- Invitation "Decline" → native `Alert` confirm ("Decline this invitation?") → `declineInvitation(id)`; success toast "Invitation declined.", row removed locally
- Empty-state button → `router.replace('/(tabs)/explore')`

## Notes
- Invitations are an independent, non-paginated in-memory slice; its fetch errors are silent so they never block the applications list.
- Invites are defensively filtered to `PENDING` client-side.
- Only the applications segment paginates (`onEndReached` is `undefined` otherwise); same ref-lock + dedupe-by-id + stale-cursor-drop pattern as explore.
