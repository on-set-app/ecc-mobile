# Bookings tab (retired)

**Route:** `/(tabs)/bookings` · **File:** `app/(tabs)/bookings.tsx`
**Status:** retired in simplification step 4. The route is a redirect; it has no UI of its own.

## Why it is gone
A booking now appears in exactly one place: the board of its project (`/projects/[id]`, see [project-detail](project-detail.md)). The board's **Offers** segment lists the ISSUED bookings and **Booked** the ACCEPTED and COMPLETED ones, one role (or all roles) at a time. Cancelled and declined bookings are listed read-only from the board's "…" menu ("Cancelled and declined"). The Projects tab's "Needs you" group points at offers waiting for a reply, a shoot coming up, and bookings to mark complete.

The producer tab bar is Projects · Talent · Messages · Account. The talent tabs are unchanged; a talent's bookings are their BOOKED rows on My applications.

## What the route does
The route stays registered (with no tab, so NativeTabs never draws it: opening it shows the role's first tab) because stored notification `actionRoute`s and old links still name it. They are rewritten before they open (`RETIRED_TAB_ROUTES`, `src/lib/notice-route.ts`): a producer lands on Projects, anyone else on My applications.

A single booking is still `/bookings/[id]` ([detail-booking](detail-booking.md)).
