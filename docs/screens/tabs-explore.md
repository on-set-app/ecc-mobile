# Explore (open castings feed)

**Route:** `/(tabs)/explore` · **File:** `app/(tabs)/explore.tsx`
**Who sees it:** signed-in talent (tab hidden for producers)

## Purpose
Talent's open-role discovery feed: all open roles on PUBLISHED projects, newest first. Tap a role to see detail and apply.

## Entry points
- "Explore" tab (talent tab bar)
- Empty-state CTA on the Applications tab (`router.replace('/(tabs)/explore')`)

## UI structure
- Header: "Open castings" (display) + subtitle "Roles open right now. Tap any to see details and apply." + `NotificationBell`
- Cursor-paginated `FlatList` of `DiscoverRoleCard` rows. Each card:
  - Uppercase project caption (project type · "City, Governorate")
  - Producer row: initials `Avatar` (28), company name, "Verified" tag if verified, drill-in chevron — tappable, drills to producer public profile
  - Role title, meta line (category · gender · age range "min–max")
  - Tags row: gold pay pill (formatted EGP amount when PAID with amount, else pay-status label) + shoot-window tag (localized dates, RTL-aware range separator)
- Footer spinner while paginating

## States
- Loading/idle: centered spinner
- Error (first load only): "Couldn't load castings." + message + "Try again" button
- Empty: "No open roles right now. Check back soon." + hint + "Refresh" button
- Refreshing: pull-to-refresh; a failed refresh after first success is silent (keeps data)

## Actions & navigation out
- Refresh / paginate → `listOpenRoles({ cursor?, limit: 20 })` (discovery-client)
- Tap card → `/roles/[id]` with `projectId` param
- Tap producer row → `/profiles/producer/[id]`
- Bell → notifications (via `NotificationBell` component)

## Notes
- Refetches on every focus (`useFocusEffect`).
- Pagination: `PAGE_SIZE 20`, `onEndReachedThreshold 0.4`, in-flight lock in a ref (stale-closure guard), appended pages dedupe by id and are dropped if a refresh replaced the cursor mid-flight. Pagination errors are silent.
- Empty-state "Refresh" resets `hasLoadedRef` so a failing refetch surfaces the error state instead of hanging.
