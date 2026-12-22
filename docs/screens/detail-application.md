# Application detail (producer)

**Route:** `/applications/[id]` · **File:** `app/applications/[id].tsx`
**Who sees it:** Signed-in producer reviewing one application to their project.

## Purpose
One applicant against one role: their media, the deciding facts and the cover note, and the decision (shortlist, not this time, offer).

## Entry points
- Row tap on the applicants board (with the up/down pager through that list).
- Compare, a booking's Manage booking, notification routes (`/applications/:id`).

## UI structure
- Page header (`ProjectPage`): round Back, the talent's name, then the round up/down pager (only when arrived from a list) and, on the shortlist, a round "…" with Remove from shortlist.
- Media strip (comp-card picks, else the headshot); tap opens the full-screen viewer.
- Identity: name with the verified check, gender · age · place (Minor flagged), the role applied for with advisory outside-range words, then the one status tag and a closing note (rejected, withdrawn, closed project, or archived project).
- **Cover note** section (when there is one), **Profile** section (categories, skills as stacked facts), then private notes and View full profile rows.
- Floating dock (`FloatingActionBar`): round Message (when a thread exists) and round Not this time (while the application is live), and one primary by status: Shortlist (SUBMITTED), Make an offer (SHORTLISTED), View offer (an offer out), Open booking (BOOKED).
- **Send offer** sheet (form sheet, one big footer button): the talent with the role and project, a Terms group (pay, shoot dates) with a footer on what the talent receives, the optional note, an optional **Reply by** day (the app's calendar field, from today in Cairo up to the project's first shoot day when it has one, with Remove date once picked; left out once the first shoot day is behind today; for reference only, the talent can still answer after it) and optional **Usage rights** (at most 1000 characters, with a "n / 1000" counter under the box; `UsageTermsField`, shared with the thread's sheet), then "Send offer" and the line that ON-SET doesn't handle payments or contracts.

## States
- Loading and error: the shared page state with Back.
- `app.talent` missing → the page header alone (defensive).

## Actions & navigation out
- Load: `GET /applications/:id` on focus, plus the project for the role context.
- Shortlist / Remove from shortlist / Not this time (asks first) / Send offer (`issueBooking`) as before; the offer sends `replyBy` (`YYYY-MM-DD`) and `usageTerms` only when set (`src/lib/offer-extras.ts`), so its body is unchanged for an offer without them. The sheet checks the day before sending (Send offer waits while it is out of range), and a 400 `VALIDATION_FAILED` naming `replyBy` (with `today` or `shootStart`) or `usageTerms` is shown under that field instead of a toast; Message → the thread; View offer / Open booking → `/bookings/:id`; View full profile → the talent profile; notes → the private notes screen.

## Notes
- Shortlisting waits while the project is closed or archived; Make an offer waits while it is archived. The closing note says which.
