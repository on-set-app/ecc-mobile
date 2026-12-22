# Application detail (producer)

**Route:** `/applications/[id]` · **File:** `app/applications/[id].tsx`
**Who sees it:** Signed-in producer reviewing one application to their project.

> **Project team (B6).** The bar's Shortlist needs `APPLICANT_SHORTLIST`, Make an offer `OFFER_SEND`, and "…" (Remove from shortlist, Not this time) `APPLICANT_DECIDE`, read from the project's `myPermission` (`readApplicantProject` in `src/lib/applicant-project.ts`). Until the project is read no gated action shows; if the read fails the screen stays read-only with a footnote and Try again. A missing `myPermission` means owner only on a loaded project (an older server). A `PROJECT_PERMISSION_DENIED` / `PROJECT_OWNER_UNAVAILABLE` refusal is toasted and the project read again. Once the application has a `threadId`, "Message <first name>" (needs `MESSAGE`, a drawn speech bubble leading like the notes row's lock) opens `/threads/[id]`. A failed project re-read clears the project, so its old permission stops gating. The notes sheet (`/applications/[id]/notes`, `?projectId=` as a hint only) reads the application and its project itself: until then neither the field nor a trash shows; a viewer reads without the field, the trash shows on the caller's own notes (anyone's for the owner), and once a teammate has written each note names its author ("You" or their company).

> **Team notes (B6, `teamVisible`).** A note from before teams comes with `teamVisible: false` (only ever to its author, with `mine: true`); its row adds a quiet 12pt lock and "Only visible to this account" under the date, read out with the row (`noteIsPrivate`, `NoteRow` `privateToAuthor`). An absent key (older server) is a team note. Nothing makes a note private or shares one. The applicant row reads "Team notes" (the lock stays: talent never sees them), the sheet's title "Notes · <name>", and the helper under the field "Shared within project only"; an older private note carries its own mark. A delete answered 404 (already deleted, or a note the reader can't see) drops the note and the count with no error (`noteDeleteWasGone` in `src/lib/applicant-notes.ts`). Note lists and `noteCount` are per reader: two members may see different counts on one applicant. The app never compares or caches counts across users; R-12 shows its own read's `noteCount`, and the sheet publishes only the reader's own server count (`applicant-notes-events`, in memory).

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
- Make an offer sheet: the offer waits for the stored tick "I understand ON-SET does not handle payments or contracts." (`ConsentTicks`, cleared when the sheet closes).
- Book confirm: `POST /applications/:id/book` (`issueBooking`, optional note, `consents` OFFER_NO_PAYMENTS_OR_CONTRACTS) → toast "Booking offered. Waiting for the talent." → `router.replace('/bookings/:id')`.
- "View profile" → `/profiles/talent/:id`; "Open booking" → `/bookings/:id`.

## Notes
- Reject is one tap with no confirmation — only booking gets a confirm sheet (fat-finger guard on the gold CTA).
