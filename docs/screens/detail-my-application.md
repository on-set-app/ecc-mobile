# Application details (talent)

**Route:** `/my-applications/[id]` · **File:** `app/my-applications/[id].tsx`
**Who sees it:** Signed-in talent, for one of their own applications.

## Purpose
Where one application stands, what happens next, and the way to the offer or booking.

## Entry points
- A row on My applications, or on the Roles tab's Applied segment.
- Notification routes for an application.

## UI structure
- **Header in the page**: round Back (`safeBack` to `/my-applications`) and "Application details".
- **Lead card**: the status `Tag` (`applicationStatusTone`), "role · project" (title2), and one sentence on what the status means.
- Shoot dates as a fact row when the role has them.
- **Timeline** (`StatusTimeline`): one card of icon rows built by `src/lib/application-timeline.ts`: a check for a done step (with its date), a clock for the current one, a calendar for a step still to come ("Not yet", muted). "Seen" appears only once the producer has looked. No self-tape step.
- **What you sent**: the note, when there is one.
- Message producer (secondary; the chat exists from the shortlist on), View role (secondary), Withdraw application (destructive; SUBMITTED / SHORTLISTED only).
- **FloatingActionBar**: the next step when there is one: View offer or View booking (both open `/bookings/[id]`).

## States
- The tapped row paints at once (`application-cache`); spinner otherwise; an error line when the application is not found or the read fails.

## Actions & navigation out
- Load on focus: `GET /applications/me` paged until the application is found (`findOwnApplication`; there is no talent-side `GET /applications/:id`), then `GET /bookings/me/:id` for the booking's status when there is one.
- Withdraw: confirm sheet → `POST /applications/:id/withdraw` → the status updates in place.
- Message producer → `/threads/[id]`; View role → `/roles/[id]` with `applicationId`.
