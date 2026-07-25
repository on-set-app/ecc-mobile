# Bookings (producer dashboard)

**Route:** `/(tabs)/bookings` · **File:** `app/(tabs)/bookings.tsx`
**Who sees it:** signed-in producers (tab hidden for talent; talent deep-links see a placeholder)

## Purpose
Producer's cross-project bookings dashboard, folder-segmented into Active / Complete / Cancelled. Talent has no bookings tab — their bookings surface inline as BOOKED rows on the Applications tab.

## Entry points
- "Bookings" tab (producer tab bar)
- Deep-link as talent → `NotProducerView` placeholder (no redirect)

## UI structure
- Header: "Bookings" (display) + `NotificationBell`
- `Segment` over folders: "Active" / "Complete" / "Cancelled"
- `ScrollView` (not FlatList) of `BookingRow` cards:
  - Talent `Avatar` (56, photo or initials)
  - Uppercase context line: `ROLE TITLE · Project title`
  - Talent display name
  - `BookingStatusBadge` + gold pay `Tag` (formatted EGP when PAID with amount, else pay-status label)
  - Drill-in chevron

## States
- Session hydrating: centered spinner (avoids flashing the "For producers" splash)
- Not producer: "For producers" / "Bookings of talent on your projects appear here once you start hiring."
- Loading: inline spinner under header
- Error (first load only): message card + "Try again"
- Empty per folder: "No active bookings." (+ hint "Shortlist talent from your project applications to issue your first booking.") / "No completed bookings yet." / "No cancelled or declined bookings."
- Pull-to-refresh

## Actions & navigation out
- Refresh / folder switch → `listProducerBookings({ folder, limit: 50 })` (booking-client)
- Tap row → `/bookings/[id]` (detail screen owns cancel/complete CTAs)
- Bell → notifications

## Notes
- No cursor pagination — single fetch of up to 50 per folder.
- Switching folders refetches via `useFocusEffect` dep on `folder`; a fetch failure after first success is silent, which can leave the previous folder's rows on screen.
- Rows with missing `talent` or `role` render null defensively.
