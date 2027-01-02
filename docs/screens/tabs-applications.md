# My applications (talent)

**Route:** `/my-applications` · **File:** `app/my-applications/index.tsx`
**Who sees it:** signed-in talent. A pushed screen: Back returns to Roles (or lands there on a cold start).

## Purpose
Every application the talent has sent, with where each stands.

## Entry points
- "My applications" under the Roles tab's segments, and Today's My applications row.
- "View applications" after applying; the accepted-offer screen.
- The retired `/(tabs)/applications` route, which redirects here (stored notification routes are folded here in `src/lib/notice-route.ts`).
- `?segment=invitations` (an old link to the Invitations segment) redirects to [invitations](invitations.md) without reading the list.

## UI structure
- **Navigation bar** (`NativeHeader`): system Back and "My applications".
- `Segment`: All / Submitted / Offers (`src/lib/my-applications.ts`):
  - All: everything; "In progress" first, then "Closed" (not selected, withdrawn).
  - Submitted: SUBMITTED or SHORTLISTED with no offer yet.
  - Offers: an offer or a booking on it (`activeBookingId`, or BOOKED).
- The notifications-off tip once an application was sent this session.
- One card of rows per group (`ApplicationRows`): the role, "project · when", the status `Tag` trailing, a chevron.
- "Show more" while the server has more pages.

## States
- A segment with no rows among the pages read so far reads older pages by itself (up to 5), then offers "Check older applications"; it never says "none" while the server has more. Show more reads until it has a row to add.
- Loading spinner; error (first load only) with Retry; empty (All): the "next scene" art, "You haven't applied to any roles yet.", "Browse roles"; empty segment: a short line pointing back to All.
- Pull to refresh; a failed refresh after a good load keeps the data.

## Actions & navigation out
- `listOwnApplications({ limit: 20 })` (GET /v1/applications/me) on focus and when booking data changes; "Show more" → the next cursor (deduped by id; a page that races a refresh is dropped).
- The segments filter the loaded pages on the device.
- Tap a row → `/my-applications/[id]` (the row is remembered so the timeline paints at once).
