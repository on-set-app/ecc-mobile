# Application detail (producer)

**Route:** `/applications/[id]` · **File:** `app/applications/[id].tsx`
**Who sees it:** Signed-in producer reviewing one application to their project.

## Purpose
Full talent preview + cover note for a single application; the producer drives the application state machine (shortlist / reject / book) and manages self-tape requests from here.

## Entry points
- Row tap from `/projects/[id]/applications`.
- Notification actionRoutes (`/applications/:id`).

## UI structure
- Header: back chevron + "Back" (`safeBack` → `/(tabs)/applications`).
- Hero: 120pt Avatar, talent display name, meta (gender · age · city, governorate), "View profile" accent link → talent public profile, then status Tag + optional "Minor" warning Tag.
- Sections (each with uppercase eyebrow): Categories tags, Skills tags, "Cover note" card (if any), "Attachments" card showing "{{count}} files attached" (gallery deferred), "Self-tape" section rendering the newest `TapeRequestCard` (producer view; card handles cancel/stale itself).
- Sticky **ProducerActionBar** (status-dependent):
  - `SUBMITTED` → optional "Request self-tape" ghost row + [Shortlist (primary)] [Pass (ghost)].
  - `SHORTLISTED` → same tape row + [Book talent (primary)] [Pass (ghost)].
  - `BOOKED` → "Open booking" button (disabled if no `activeBookingId`).
  - `REJECTED` → banner "You passed on this candidate."; `WITHDRAWN` → "Talent withdrew their application."
- Owns **BookConfirmSheet**: "Book this talent?" + body "{{name}} will be notified and can accept or decline. Pay terms snapshot from the role.", optional note input, Cancel / "Confirm booking". Note resets on close; scrim dismiss blocked while busy.
- Owns **TapeRequestSheet** (shared component): creates a self-tape request for this application.

## States
- Loading: centered spinner. Error: "Couldn't load applications."-style block + Back.
- `app.talent` missing → renders an empty backdrop (defensive).
- Tape slice is independent: tape fetch failures are silent and never block the application detail.
- Tape CTA only shows when status is SUBMITTED/SHORTLISTED **and** no tape request is currently `REQUESTED`.

## Actions & navigation out
- Load: `GET /applications/:id` + `GET /applications/:id/tape-requests` on focus.
- Shortlist: `POST /applications/:id/shortlist` → toast "Talent shortlisted."
- Reject: `POST /applications/:id/reject` → info toast "Application rejected." (no confirm sheet).
- Book confirm: `POST /applications/:id/book` (`issueBooking`, optional note) → toast "Booking offered. Waiting for the talent." → `router.replace('/bookings/:id')`.
- Request tape: sheet posts `POST /applications/:id/tape-requests`; created request is prepended locally.
- "View profile" → `/profiles/talent/:id`; "Open booking" → `/bookings/:id`.

## Notes
- Reject is one tap with no confirmation — only booking gets a confirm sheet (fat-finger guard on the gold CTA).
- Newest tape is re-sorted client-side by `createdAt` even though the API returns newest-first.
- Scroll bottom padding grows (+140 vs +80) when the tape CTA row is present.
