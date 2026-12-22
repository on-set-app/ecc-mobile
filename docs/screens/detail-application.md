# Application detail (producer)

**Route:** `/applications/[id]` · **File:** `app/applications/[id].tsx`
**Who sees it:** Signed-in producer reviewing one application to their project.

## Purpose
Full talent preview + cover note for a single application; the producer drives the application state machine (shortlist / reject / book) from here.

## Entry points
- Row tap from `/projects/[id]/applications`.
- Notification actionRoutes (`/applications/:id`).

## UI structure
- Header: back chevron + "Back" (`safeBack` → `/my-applications`).
- Hero: 120pt Avatar, talent display name, meta (gender · age · city, governorate), "View profile" accent link → talent public profile, then status Tag + optional "Minor" warning Tag.
- Sections (each with uppercase eyebrow): Categories tags, Skills tags, "Cover note" card (if any), "Attachments" card showing "{{count}} files attached" (gallery deferred).
- Sticky **ProducerActionBar** (status-dependent):
  - `SUBMITTED` → [Shortlist (primary)] [Pass (ghost)].
  - `SHORTLISTED` → [Book talent (primary)] [Pass (ghost)].
  - `BOOKED` → "Open booking" button (disabled if no `activeBookingId`).
  - `REJECTED` → banner "You passed on this candidate."; `WITHDRAWN` → "Talent withdrew their application."
- Owns **BookConfirmSheet**: "Book this talent?" + body "{{name}} will be notified and can accept or decline. Pay terms snapshot from the role.", optional note input, Cancel / "Confirm booking". Note resets on close; scrim dismiss blocked while busy.

## States
- Loading: centered spinner. Error: "Couldn't load applications."-style block + Back.
- `app.talent` missing → renders an empty backdrop (defensive).

## Actions & navigation out
- Load: `GET /applications/:id` on focus.
- Shortlist: `POST /applications/:id/shortlist` → toast "Talent shortlisted."
- Reject: `POST /applications/:id/reject` → info toast "Application rejected." (no confirm sheet).
- Book confirm: `POST /applications/:id/book` (`issueBooking`, optional note) → toast "Booking offered. Waiting for the talent." → `router.replace('/bookings/:id')`.
- "View profile" → `/profiles/talent/:id`; "Open booking" → `/bookings/:id`.

## Notes
- Reject is one tap with no confirmation — only booking gets a confirm sheet (fat-finger guard on the gold CTA).

## Guardian-managed minors (B7)
- While the guardian switch is on, a guardian-managed child leads the age line with "Guardian-managed" instead of the danger "Minor" when the role is for guardian-managed minors; on an adult role, or while the role is not loaded, the "Minor" warning stays beside the mark. The applicants board's rows do the same (see [project-detail](project-detail.md)). Off, the "Minor" warning shows as before.
