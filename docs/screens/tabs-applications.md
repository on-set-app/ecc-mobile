# Applications (talent inbox)

**Route:** `/(tabs)/applications` · **File:** `app/(tabs)/applications.tsx`
**Who sees it:** signed-in talent (tab hidden for producers)

## Purpose
Triple-duty talent inbox behind a 3-way `Segment` control: Applications (paginated), Invitations (invite-to-apply cards), and Tapes (self-tape request cards).

## Entry points
- "Applications" tab (talent tab bar)

## UI structure
- Header: "My applications" (display) + subtitle "Tap any to revisit the role." (applications segment, non-empty only) + `NotificationBell`
- `Segment`: "Applications" / "Invitations" / "Tapes" — each label suffixed with "(N)" when count > 0
- One `FlatList` renders the active segment's rows:
  - **ApplicationRow**: uppercase project title, role title, status `Tag` (Submitted / Shortlisted / Not selected / Booked / Withdrawn via `applicationStatusTone`), plus a "View booking" accent cue when BOOKED with `activeBookingId`
  - **InvitationCard**: producer name (+ "Verified" tag), relative timestamp, role title + uppercase project title, optional quoted note, buttons "View role" (primary) and "Decline" (ghost)
  - **TapeRequestCard** (`src/screens/tape/TapeRequestCard`, `viewer="TALENT"`)
- Footer spinner while paginating (applications segment only)

## States
- Loading/idle: centered spinner (applications fetch drives it)
- Error (first load only): "Couldn't load applications." + message + "Try again"
- Empty per segment: applications — "You haven't applied to any roles yet." + "Open castings" button; invitations — "No invitations right now."; tapes — "No tape requests."
- Pull-to-refresh refreshes all three slices

## Actions & navigation out
- Refresh → `listOwnApplications({ limit: 20 })` (GET /v1/applications/me) + `listMyInvitations()` + `listMyTapeRequests()` in parallel; paginate → `listOwnApplications({ cursor })`
- Tap application row → `/bookings/[id]` if BOOKED with `activeBookingId`, else `/roles/[id]` (with `projectId`)
- Invitation "View role" → `/roles/[id]` (applying there resolves the invite server-side — acceptance is implicit)
- Invitation "Decline" → native `Alert` confirm ("Decline this invitation?") → `declineInvitation(id)`; success toast "Invitation declined.", row removed locally
- Tape card updates patch local state via `onUpdated`; `onStale` refetches tapes
- Empty-state button → `router.replace('/(tabs)/explore')`

## Notes
- Invitations and tapes are independent, non-paginated in-memory slices; their fetch errors are silent so they never block the applications list.
- Invites are defensively filtered to `PENDING` client-side.
- Only the applications segment paginates (`onEndReached` is `undefined` otherwise); same ref-lock + dedupe-by-id + stale-cursor-drop pattern as explore.
- A tape a talent just answered stays visible in its SUBMITTED/DECLINED state until the next focus refresh (the /me endpoint returns open requests only).
