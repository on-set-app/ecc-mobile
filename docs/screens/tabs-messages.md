# Messages (inbox)

**Route:** `/(tabs)/messages` · **File:** `app/(tabs)/messages.tsx`
**Who sees it:** both roles (talent + producer), signed in

## Purpose
One inbox for every conversation the person can see: find one by name, project or message text, filter to unread or pinned, pin the ones that matter, and clear the unread counts in one tap.

## Entry points
- "Messages" tab (both tab bars)

## UI structure
- `ScreenHeader` (tab root): large title "Messages", one round button "Mark all as read" (two ticks). "{{count}} unread" under the title while `totalUnreadCount > 0`.
- `SearchField`: "Search people, projects or messages" (max 100 characters, a clear button). Debounced 300 ms, sent as the server's `q`.
- `Segment`: All / Unread / Pinned.
- `NotificationsOffTip` (C2) while notifications are off.
- The threads as one `ListGroup` (a veiled card; no glass per row) in a scroll view that pages on scroll. `ThreadRow`:
  - `Avatar` (52), the other side's name (semibold when unread) and the verified mark.
  - Context line: the one status word ("Booked", "Closed"; pending says nothing), role · project.
  - Last message, two lines.
  - Trailing: the stamp, then the pin mark (gold push pin, spoken "Pinned") and the tally count when unread.
- Footer spinner while a page loads.

## States
- Loading (first load): spinner under the header.
- Error for a new list (first load, a new tab or a new search): "Couldn't load messages." + the reason + "Try again". The header stays, so the search and tabs are never lost. A refresh of the list on screen fails quietly.
- Empty, by filter (`inboxEmptyCopy`, `src/lib/inbox.ts`):
  - a search, in any tab: "No results for “…”" / "Try a name, a project or a word from the chat."
  - Unread: "You're all caught up" / "Conversations with new messages show up here."
  - Pinned: "No pinned conversations" / "Press and hold a conversation to pin it to the top."
  - All: "No conversations yet" with the role's hint (talent: wait for a shortlist; producer: shortlist an applicant).
- Pull to refresh.

## Actions & navigation out
- List: `GET /threads/me` via `listThreads(inboxQuery(tab, search, page))`:
  - All → no filter; Unread → `unread=true`; Pinned → `pinned=true`.
  - A search adds `q` (trimmed, at most 100).
  - Pinned and a search also send `state=all`, so a pinned or searched-for closed thread is found. All and Unread list open threads, like the unread count.
- Tap a row → `/threads/[id]`.
- Long press a row → a menu with "Pin conversation" / "Unpin". The screen reader gets the same as a row action. The row moves at once (`upsertThread` + `withPin`); the server's `ThreadView` replaces it; a failure puts it back and shows a toast. Pinned also from the chat's options sheet.
- Mark all as read → `POST /threads/mark-all-read`. Every count goes to 0 (the Unread tab empties), the app-icon badge is re-synced (`syncAppBadge`), and a toast says "All caught up", or "Nothing unread. You're up to date." when `count` is 0.

## Notes
- Order is the server's: pinned first (newest pin first), then the newest message. The client keeps it after a local pin (`compareInbox`).
- Only the newest request paints (request sequence, as in discover). Pages: in-flight ref lock, dedupe by id, a page is dropped if a newer list replaced the one it belongs to.
- The cursor is opaque. A page refused as a stale cursor (400 `VALIDATION_FAILED` "Invalid pagination cursor") restarts the list from page 1, quietly, once per list (`shouldRestartInbox`, reusing `isStaleSearchCursor`).
- `totalUnreadCount` covers all open threads whatever the filter; every response, pages included, refreshes it.
- No "You:" prefix on the preview: `ThreadView` carries no sender for the last message.
