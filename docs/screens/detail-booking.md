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
- Header: back chevron + "Back" (`safeBack`; with no history a producer lands on `/(tabs)/projects`, a talent on `/(tabs)/applications`).
- Status hero: role title (display), project title eyebrow, `BookingStatusBadge`.
- Counterparty card: Avatar + "TALENT"/"PRODUCER" eyebrow + name (producer sees talent w/ photo; talent sees producer company name, no photo).
- "Contract terms" card: Pay (EGP currency for PAID, else pay-status label), Issued date, Accepted/Completed dates when present.
- Conditional cards: "Note from producer", "Decline reason", "Cancellation reason".
- **RatingSection** (COMPLETED + ratings fetched): "Ratings" eyebrow; if no own rating → "Rate your experience" form (star `RatingInput` + optional comment + "Submit rating", disabled below min score); else "Your rating" read-only block. Counterparty block: their stars+comment if revealed, or "They've rated — submit yours to reveal their review." hint.
- Sticky **BookingActionBar** (role × status):
  - Talent + ISSUED → [Accept (primary)] [Decline (ghost)].
  - Talent + ACCEPTED → banner "Booking confirmed. Waiting for the producer to mark it complete after the shoot."
  - Producer + ISSUED → [Cancel booking (ghost)]; Producer + ACCEPTED → [Mark complete (primary)] [Cancel booking].
  - DECLINED/CANCELLED/COMPLETED → terminal banners ("Booking was declined." / "Booking was cancelled." / "Booking complete.").
- Owns **ReasonSheet**: modal for decline (talent) / cancel (producer) with "Optional reason" input; scrim dismiss blocked while busy; reason cleared on close/confirm.

## States
- Loading spinner; error block ("Couldn't load booking." + Back).
- Ratings fetch is non-fatal — on error the block simply doesn't render (refetched on next focus).

## Actions & navigation out
- Load: producer → `GET /bookings/:id`; talent → `GET /bookings/me/:id`. Ratings: `GET /bookings/:id/ratings` when COMPLETED.
- Accept: `POST /bookings/:id/accept` → "Booking accepted."
- Decline: `POST /bookings/:id/decline` (optional reason) → "Booking declined."
- Cancel: `POST /bookings/:id/cancel` (optional reason) → "Booking cancelled."
- Complete: `POST /bookings/:id/complete` → "Booking marked complete." then rating fetch.
- Submit rating: `POST /bookings/:id/rating`; `RATING_ALREADY_EXISTS` → warning "You've already rated this booking." + refetch; `NOT_ELIGIBLE` → warning; else server error toast.

## Notes
- ADMIN role falls through the producer branch check and renders no action bar (returns null).
- A comment in the file records that the old review CTA / recent-reviews card was removed in the Credits/Productions refactor — profiles carry work history instead.
- Dates via `toLocaleDateString` (`ar-EG`/`en-GB`).
