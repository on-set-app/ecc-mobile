# Application detail (producer)

**Route:** `/applications/[id]` · **File:** `app/applications/[id].tsx`
**Who sees it:** Signed-in producer reviewing one application to their project.

> **Project team (B6).** The bar's Shortlist needs `APPLICANT_SHORTLIST`, Make an offer `OFFER_SEND`, and "…" (Remove from shortlist, Not this time) `APPLICANT_DECIDE`, read from the project's `myPermission` (`readApplicantProject` in `src/lib/applicant-project.ts`). Until the project is read no gated action shows; if the read fails the screen stays read-only with a footnote and Try again. A missing `myPermission` means owner only on a loaded project (an older server). A `PROJECT_PERMISSION_DENIED` / `PROJECT_OWNER_UNAVAILABLE` refusal is toasted and the project read again. Once the application has a `threadId`, "Message <first name>" (needs `MESSAGE`, a drawn speech bubble leading like the notes row's lock) opens `/threads/[id]`. A failed project re-read clears the project, so its old permission stops gating. The notes sheet (`/applications/[id]/notes`, `?projectId=` as a hint only) reads the application and its project itself: until then neither the field nor a trash shows; a viewer reads without the field, the trash shows on the caller's own notes (anyone's for the owner), and once a teammate has written each note names its author ("You" or their company).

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
