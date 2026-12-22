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
- The producer Bookings tab is retired ([tabs-bookings](tabs-bookings.md)).

## UI structure
The header is drawn in the page (`ProjectPage`, UI/UX step 4b) for both sides; the navigation bar is hidden, the edge swipe still goes back, and Android hardware back with no history takes the same fallback as the round Back. The talent sees round Back and "Booking details" only (no "…"), the ticket, the schedule check, Decline, Accept in the bar, the paid-on-time question, the ratings and their footnotes; Manage booking and the producer's payment line never show to a talent.
- **Page header**: round Back (`safeBack`; with no history a producer lands on `/(tabs)/projects`, a talent on `/my-applications`), "Booking details", and the producer's **round "…"** while the booking is ISSUED or ACCEPTED: a menu with "Cancel booking", then the reason sheet.
- The "booked" illustration (ACCEPTED), then the headline sentence saying where the booking stands.
- **The ticket** (`BookingOfferCard`, static, no status pill): the lead card with the head word (Offer / Booking) and reference, the role title, project · producer, the facts (shoot dates, fee, where), the producer's note and any decline / cancel / block reason.
- The schedule check (`ConflictNotice`) on the talent's read of an ISSUED offer.
- **Decline** (talent, ISSUED): a solid secondary button in the page; destructive with a text label, so not in the floating bar.
- "You can mark it complete after <date>" under the ticket while Mark complete waits for the shoot to end.
- One inset group: the other side (avatar, name, Talent / Producer), then each step with its date (issued, accepted, declined, cancelled, completed). For the producer the group also carries, each only when set: **Reply by** while the offer is open (the Cairo calendar day; once `replyByPassed`, a quiet "The day has passed. They can still answer." under it), and the talent's own marks as steps, **Talent confirmed attendance** and **Talent marked the shoot done** (neither changes the status or unlocks rating).
- **Usage rights** (producer, `usageTerms`, when set): the text in full, in its own direction.
- **Manage booking** (producer): a View application row that opens the application behind the booking.
- Paid-on-time attestation (talent, COMPLETED + PAID), **RatingSection** (COMPLETED), and the footnotes (closed note, waiting for completion, paid directly; for the producer while ISSUED or ACCEPTED, that the fee is paid to the talent directly and ON-SET doesn't handle payments or contracts).
- **FloatingActionBar** with the one amber primary (`bookingDetailActions` in `src/lib/detail-layout.ts`):
  - Talent + ISSUED → "Accept offer" (opens the Accept confirmation sheet; loading while busy).
  - Producer + ACCEPTED → "Mark complete" (confirm sheet; disabled until the day after the last shoot day).
  - Every other state, a closed booking, and an admin reader: no bar.
- Owns the Accept confirmation sheet and the reason sheet (decline / cancel).

## States
- Loading and error: the shared page state ("Couldn't load booking." + Back).
- Ratings fetch is non-fatal — on error the block simply doesn't render (refetched on next focus).

## Actions & navigation out
- Load: producer → `GET /bookings/:id`; talent → `GET /bookings/me/:id`. Ratings: `GET /bookings/:id/ratings` when COMPLETED.
- Accept: `POST /bookings/:id/accept` → "Booking accepted."
- Decline: `POST /bookings/:id/decline` (optional reason) → "Booking declined."
- Cancel: `POST /bookings/:id/cancel` (optional reason) → "Booking cancelled."
- Complete: `POST /bookings/:id/complete` → "Booking marked complete." then rating fetch.
- Submit rating: `POST /bookings/:id/rating`; `RATING_ALREADY_EXISTS` → warning "You've already rated this booking." + refetch; `NOT_ELIGIBLE` → warning; else server error toast.

## Notes
- An ADMIN reader gets no actions (no bar, no "…", no Decline).
- A comment in the file records that the old review CTA / recent-reviews card was removed in the Credits/Productions refactor — profiles carry work history instead.
- Dates via `toLocaleDateString` (`ar-EG`/`en-GB`).
