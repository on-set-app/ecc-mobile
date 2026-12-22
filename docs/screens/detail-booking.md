# Booking detail (dual-role)

**Route:** `/bookings/[id]` · **File:** `app/bookings/[id].tsx`
**Who sees it:** Both talent and producer — same route, role-aware fetch + action bar. Role comes from the session (`session.pair.user.role`), defaulting to TALENT.

## Purpose
The "contract" view for one booking: frozen terms, counterparty, lifecycle actions, and (once COMPLETED) double-blind ratings.

## Entry points
- The project board (`/projects/[id]`): every row on its Offers and Booked segments, and on the "Cancelled and declined" list in its "…" menu.
- The Projects tab's "Needs you" rows: a shoot coming up, and a booking to mark complete.
- On `/applications/[id]`: "View offer" while an offer is out (SHORTLISTED with an ISSUED booking), "Open booking" once BOOKED.
- `router.replace` after issuing a booking, and notification actionRoutes.
- Talent: Today's offer card and next-shoot row, the next step on application details (View offer / View booking), notification routes.
- The producer Bookings tab is retired ([tabs-bookings](tabs-bookings.md)).

## UI structure — talent
The talent's side is drawn by `TalentBookingBody` (`src/screens/booking/TalentBookingBody.tsx`) under a header in the page: round Back (`safeBack`; with no history `/my-applications`) and "Offer details" (ISSUED, DECLINED, CANCELLED) or "Shoot details" (ACCEPTED, COMPLETED).
- **Lead card**: the status `Tag` (the offer in accent), "role · project", the producer (with the verified mark), and the headline sentence saying where it stands.
- The schedule check (`ConflictNotice`) on an open offer; a clash never blocks Accept.
- **Fact rows**: Shoot / Date, Where (the street address once accepted), Role (booked), Proposed rate / Pay, **Reply by** on an open offer when the producer set a day (the Cairo calendar day, in the app's language; once `replyByPassed`, a quiet "The day has passed. You can still answer." under it: Accept and Decline still work), Contact (booked), Reference (the booking's short reference), and **Call the producer** with the producer's phone while the talent's own read carries `producerPhone` (ACCEPTED, no block). Tapping it opens `tel:` (a toast if the phone app cannot open); its label reads the name and the number digit by digit ("Call the producer" when there is no name), and Arabic-Indic digits are converted for the link.
- **Usage rights** (`usageTerms`) in full, on every status, when set; the producer's note; the talent's decline reason and the producer's cancellation reason; on an open offer, the line that ON-SET does not handle payments, contracts or negotiations.
- **Confirm attendance** while the booking is ACCEPTED and the talent has not confirmed yet, and **Mark shoot complete** (confirm sheet: the producer sees it; ratings still open with the producer's complete) while ACCEPTED, not yet marked, and the last shoot day has ended (the producer's own rule, `talentShootSteps` in `src/lib/detail-layout.ts`; a project without dates allows it). Both stay hidden on a closed booking and when the server leaves `talentAttendanceConfirmedAt` out of the booking (an older server without the routes). Once done, each is a dated line in the history: "You confirmed attendance", "You marked the shoot done". Marking it done does not unlock rating.
- Discuss terms (offer) / Message producer (booked): the chat, found through the application the booking came from (looked up only while the button can show, and again when a cached application has no thread yet); left out when there is none. Decline offer (destructive) on an open offer.
- Paid-on-time attestation (COMPLETED + PAID); **Review your experience** (a row to `/bookings/[id]/review`) once COMPLETED, not closed, and not yet rated; the ratings read-only once given; the history (issued, accepted…) with dates; the closed / waiting-for-completion footnotes.
- **FloatingActionBar**: "Accept offer" on an open offer → the Accept confirmation sheet.

## Booked and review (talent)
- `/bookings/[id]/accepted` (`app/bookings/[id]/accepted.tsx`): after accepting, the "booked" art, "You're booked.", a line on agreeing the commercial terms directly, "View shoot details" (back to the booking, which re-reads it: accept's own response does not carry the phone) and My applications. No swipe back.
- `/bookings/[id]/review` (`app/bookings/[id]/review.tsx`): "Review your experience": the shoot, the stars ("Rating"), "Your review" (optional), the line that reviews are about professionalism and the experience, not appearance, and Submit review.

## UI structure — producer
The header is drawn in the page (`ProjectPage`, UI/UX step 4b); the navigation bar is hidden, the edge swipe still goes back, and Android hardware back with no history takes the same fallback as the round Back.
- **Page header**: round Back (`safeBack`; with no history `/(tabs)/projects`), "Booking details", and the **round "…"** while the booking is ISSUED or ACCEPTED: a menu with "Cancel booking", then the reason sheet.
- The "booked" illustration (ACCEPTED), then the headline sentence saying where the booking stands.
- **The ticket** (`BookingOfferCard`, static, no status pill): the lead card with the head word (Offer / Booking) and reference, the role title, project · producer, the facts (shoot dates, fee, where), the **Usage rights** when set (in full, each line in its own direction; the producer's only place for them on this screen), the producer's note and any decline / cancel / block reason.
- "You can mark it complete after <date>" under the ticket while Mark complete waits for the shoot to end.
- One inset group: the talent (avatar, name), then each step with its date (issued, accepted, declined, cancelled, completed). The group also carries, each only when set: **Reply by** while the offer is open (the Cairo calendar day; once `replyByPassed`, a quiet "The day has passed. They can still answer." under it), and the talent's own marks as steps, **Talent confirmed attendance** and **Talent marked the shoot done** (neither changes the status or unlocks rating).
- **Manage booking**: a View application row that opens the application behind the booking.
- **RatingSection** (COMPLETED), the closed footnote, and while ISSUED or ACCEPTED the line that the fee is paid to the talent directly and ON-SET doesn't handle payments or contracts.
- **FloatingActionBar**: "Mark complete" on ACCEPTED (confirm sheet; disabled until the day after the last shoot day; `bookingDetailActions` in `src/lib/detail-layout.ts`). Every other state, a closed booking, and an admin reader: no bar.
- Project teams (B6): a producer's Mark complete and round "…" also need `BOOKING_MANAGE` on the booking's project (`getProject(booking.role.projectId)`, `projectAllows`). Until that project is read, or when the read fails, a teammate who may not manage the booking just views it (the ticket, the steps and View application). A booking with no role preview has no project to read: its actions show and the server decides. A `PROJECT_PERMISSION_DENIED` refusal re-reads both.
- Owns the reason sheet (cancel); the talent's page owns the Accept confirmation sheet and the decline reason sheet.

Usage rights show once on each side: in the ticket for the producer, and in the talent's own **Usage rights** section (the talent's page draws no ticket).

## States
- Loading and error: the shared page state ("Couldn't load booking." + Back).
- Ratings fetch is non-fatal — on error the block simply doesn't render (refetched on next focus).

## Actions & navigation out
- Load: producer → `GET /bookings/:id`; talent → `GET /bookings/me/:id`. Ratings: `GET /bookings/:id/ratings` when COMPLETED.
- Accept: `POST /bookings/:id/accept` → `/bookings/[id]/accepted`; the booking re-reads on focus.
- Decline: `POST /bookings/:id/decline` (optional reason) → "Booking declined."
- Confirm attendance: `POST /bookings/me/:id/confirm-attendance` `{}`; Mark shoot complete: `POST /bookings/me/:id/complete` `{}`. The answer becomes the booking on screen, keeping the producer's phone when the answer leaves it out; the buttons stay busy until it has landed. Refusals are warnings, and the ones that mean the booking moved on (changed, closed, gone) re-read it; a failed re-read leaves the page as it was: 409 `BOOKING_INVALID_TRANSITION` with `params.shootEnd` → "You can mark the shoot complete after it ends on <date>."; without it → "This booking has changed."; 403 `BOOKING_CLOSED` → "This booking is closed."; 404 → "This booking isn't available any more."
- Talent's chat: the application from `application-cache` (or `GET /applications/me`), for its `threadId`.
- Cancel: `POST /bookings/:id/cancel` (optional reason) → "Booking cancelled."
- Complete: `POST /bookings/:id/complete` → "Booking marked complete." then rating fetch.
- Submit rating (producer in the page, talent on the review screen): `POST /bookings/:id/rating`; `RATING_ALREADY_EXISTS` → warning "You've already rated this booking." (the talent goes back); `NOT_ELIGIBLE` → warning; else server error toast (a closed booking sends the talent back).

## Notes
- An ADMIN reader gets no actions (no bar, no "…", no Decline).
- A comment in the file records that the old review CTA / recent-reviews card was removed in the Credits/Productions refactor — profiles carry work history instead.
- Dates via `toLocaleDateString` (`ar-EG`/`en-GB`).
