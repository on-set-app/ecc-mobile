# Messages (inbox)

**Route:** `/(tabs)/messages` · **File:** `app/(tabs)/messages.tsx`
**Who sees it:** both roles (talent + producer), signed in

## Purpose
Shared newest-first inbox of open message threads. One row per thread with counterparty, role/project context, last-message preview, and unread indicator.

## Entry points
- "Messages" tab (both tab bars)

## UI structure
- Header: "Messages" (display) + "{{count}} unread" subtitle when `totalUnreadCount > 0` + `NotificationBell`
- Cursor-paginated `FlatList` of `ThreadRow` cards:
  - `Avatar` (56) with accent unread dot overlay when `unreadCount > 0`
  - Counterparty display name (weight 600 when unread) + "Verified" tag
  - Context line: `ROLE TITLE · Project title` (uppercased role)
  - Last message preview, 2 lines; italic/tertiary when `lastMessageKind === 'SYSTEM'`
  - Drill-in chevron
- Footer spinner while paginating

## States
- Loading/idle: centered spinner
- Error (first load only): "Couldn't load messages." + message + "Try again"
- Empty: "No conversations yet" / "When a producer shortlists you, the conversation lands here."
- Pull-to-refresh; post-first-load refresh failures are silent

## Actions & navigation out
- Refresh / paginate → `listThreads({ cursor?, limit: 20 })` (messaging-client)
- Tap row → `/threads/[id]`
- Bell → notifications

## Notes
- No segments/folders in v1; closed threads filtered server-side (`state='open'` default).
- `totalUnreadCount` is the canonical total across all open threads and is overwritten from every response (including pagination pages) to keep the badge fresh.
- Same pagination guards as explore: ref lock, dedupe by id (a thread bumped to page one by a new message must not render twice), drop page if refresh replaced cursor.
- Empty-state hint copy is talent-phrased even though producers see the same screen.
