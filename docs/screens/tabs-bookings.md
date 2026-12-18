# Bookings tab (retired)

**Route:** `/(tabs)/bookings` · **File:** `app/(tabs)/bookings.tsx`
**Status:** retired in simplification step 4. The route is a redirect; it has no UI of its own.

## Why it is gone
A booking now appears in exactly one place: the board of its project (`/projects/[id]`, see [project-detail](project-detail.md)). The board's **Offers** segment lists the ISSUED bookings and **Booked** the ACCEPTED and COMPLETED ones, one role (or all roles) at a time. Cancelled and declined bookings are listed read-only from the board's "…" menu ("Cancelled and declined"). The Projects tab's "Needs you" group points at offers waiting for a reply, a shoot coming up, and bookings to mark complete.

The producer tab bar is Projects · Talent · Messages · Account. The talent tabs are unchanged; a talent's bookings are their BOOKED rows on Applications.

## What the route does
The route stays registered (hidden from the tab bar with `tabBarItemStyle: { display: 'none' }`) because stored notification `actionRoute`s and old links still name it:

- Session hydrating: a centered spinner, so a cold-start deep link is not sent to the wrong role's tab.
- Producer → `<Redirect href="/(tabs)/projects" />`.
- Anyone else → `<Redirect href="/(tabs)/applications" />`.

A single booking is still `/bookings/[id]` ([detail-booking](detail-booking.md)).
