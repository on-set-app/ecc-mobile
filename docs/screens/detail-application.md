# Application detail (producer)

**Route:** `/applications/[id]` · **File:** `app/applications/[id].tsx`
**Who sees it:** Signed-in producer reviewing one application to their project.

> **Project team (B6).** The dock's Shortlist needs `APPLICANT_SHORTLIST`, Make an offer `OFFER_SEND`, the round Not this time and the "…" (Remove from shortlist) `APPLICANT_DECIDE`, and the round Message `MESSAGE`, read from the project's `myPermission` (`readApplicantProject` in `src/lib/applicant-project.ts`). Until the project is read no gated action shows; if the read fails the screen stays read-only with a footnote and Try again. A missing `myPermission` means owner only on a loaded project (an older server). A `PROJECT_PERMISSION_DENIED` / `PROJECT_OWNER_UNAVAILABLE` refusal is toasted and the project read again. Once the application has a `threadId`, the dock's round Message opens `/threads/[id]`. A failed project re-read clears the project, so its old permission stops gating. The notes sheet (`/applications/[id]/notes`, `?projectId=` as a hint only) reads the application and its project itself: until then neither the field nor a trash shows; a viewer reads without the field, the trash shows on the caller's own notes (anyone's for the owner), and once a teammate has written each note names its author ("You" or their company).

> **Team notes (B6, `teamVisible`).** A note from before teams comes with `teamVisible: false` (only ever to its author, with `mine: true`); its row adds a quiet 12pt lock and "Only visible to this account" under the date, read out with the row (`noteIsPrivate`, `NoteRow` `privateToAuthor`). An absent key (older server) is a team note. Nothing makes a note private or shares one. The applicant row reads "Team notes" (the lock stays: talent never sees them), the sheet's title "Notes · <name>", and the helper under the field "Shared within project only"; an older private note carries its own mark. A delete answered 404 (already deleted, or a note the reader can't see) drops the note and the count with no error (`noteDeleteWasGone` in `src/lib/applicant-notes.ts`). Note lists and `noteCount` are per reader: two members may see different counts on one applicant. The app never compares or caches counts across users; R-12 shows its own read's `noteCount`, and the sheet publishes only the reader's own server count (`applicant-notes-events`, in memory).

## Purpose
One applicant against one role: their media, the deciding facts and the cover note, and the decision (shortlist, not this time, offer).

## Entry points
- Row tap on the applicants board (with the up/down pager through that list).
- Compare, a booking's Manage booking, notification routes (`/applications/:id`).

## UI structure
- Navigation bar (`ProjectPage`): system Back, the talent's name, then the round up/down pager (only when arrived from a list) and, on the shortlist and for those who may decide, a "…" bar item with Remove from shortlist.
- Media strip (comp-card picks, else the headshot); tap opens the full-screen viewer.
- Identity: name with the verified check, gender · age · place (Minor flagged), the role applied for with advisory outside-range words, then the one status tag and a closing note (rejected, withdrawn, closed project, or archived project).
- **Cover note** section (when there is one), **Profile** section (categories, skills as stacked facts), then private notes and View full profile rows.
- Floating dock (`FloatingActionBar`): round Message (when a thread exists) and round Not this time (while the application is live), each where the caller's permission allows it, and one primary by status: Shortlist (SUBMITTED), Make an offer (SHORTLISTED), View offer (an offer out), Open booking (BOOKED).
- **Send offer** sheet (form sheet, one big footer button): the talent with the role and project, a Terms group (pay, shoot dates) with a footer on what the talent receives, the optional note, an optional **Reply by** day (the app's calendar field, from today in Cairo up to the project's first shoot day when it has one, with Remove date once picked; left out once the first shoot day is behind today; for reference only, the talent can still answer after it) and optional **Usage rights** (at most 1000 characters, with a "n / 1000" counter under the box; `UsageTermsField`, shared with the thread's sheet), then the stored tick "I understand ON-SET does not handle payments or contracts." (`ConsentTicks`, cleared when the sheet closes) and "Send offer", which waits for it.

## States
- Loading and error: the shared page state with Back.
- `app.talent` missing → the page header alone (defensive).

## Actions & navigation out
- Load: `GET /applications/:id` on focus, plus the project for the role context and the caller's permission (`readApplicantProject`).
- Shortlist / Remove from shortlist / Not this time (asks first) / Send offer (`issueBooking`) as before; the offer sends `replyBy` (`YYYY-MM-DD`) and `usageTerms` only when set, and `consents` (OFFER_NO_PAYMENTS_OR_CONTRACTS) once ticked (`issueBookingBody` in `src/lib/offer-extras.ts`), so its body is unchanged for an offer without them. The sheet checks the day before sending (Send offer waits while it is out of range, and until the tick is ticked), and a 400 `VALIDATION_FAILED` naming `replyBy` (with `today` or `shootStart`) or `usageTerms` is shown under that field instead of a toast; a project-team refusal closes the sheet, is toasted and reads the project again. Success → toast "Booking offered. Waiting for the talent." → `router.replace('/bookings/:id')`. Message → the thread; View offer / Open booking → `/bookings/:id`; View full profile → the talent profile; notes → the private notes screen.

## Notes
- Shortlisting waits while the project is closed or archived; Make an offer waits while it is archived. The closing note says which.

## Guardian-managed minors (B7)
- While the guardian switch is on, a guardian-managed child leads the age line with "Guardian-managed" instead of the danger "Minor" when the role is for guardian-managed minors; on an adult role, or while the role is not loaded, the "Minor" warning stays beside the mark. The applicants board's rows do the same (see [project-detail](project-detail.md)). Off, the "Minor" warning shows as before.
