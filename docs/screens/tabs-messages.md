# Messages (inbox)

**Route:** `/(tabs)/messages` · **File:** `app/(tabs)/messages/index.tsx`
**Who sees it:** both roles (talent + producer), signed in

## Purpose
One inbox for every conversation the person can see: find one by name, project or message text, filter to unread or pinned, pin the ones that matter, and clear the unread counts in one tap.

## Entry points
- "Messages" tab (both tab bars)

## UI structure
- `NativeHeader` (tab root): the compact title "Messages" (the search field and filter stay pinned under it), one bar item "Mark all as read". "{{count}} unread" under the title while `totalUnreadCount > 0`. That count covers open threads only (the contract); a closed row in All still shows its own unread count.
- `SearchField`: "Search people, projects or messages" (max 100 characters, a clear button). Debounced 300 ms, sent as the server's `q` as typed (trimmed and capped only): the server folds Arabic letter forms (alef forms, ى/ي, ة/ه), so the client must not.
- `Segment`: All / Unread / Pinned.
- `NotificationsOffTip` (C2) while notifications are off.
- The threads in a virtualized `FlatList` (`onEndReached`, `initialNumToRender` 8, `windowSize` 7), drawn as one grouped card a row at a time: each row sits in a `ListGroupCell` (the card's veil, `ownGlass={false}`; the first cell rounds the top, the last the bottom, the inner edges have no rim and a hairline starting at the text separates rows). `ThreadRow` is memoized and gets stable callbacks:
  - `Avatar` (52), the other side's name (semibold when unread) and the verified mark.
  - Context line: the one status word (`inboxRowStatusKey`), then role · project. "Closed" for a closed thread (its state or closedAt, or the viewing talent's block, as the chat decides it) or an archived one, pinned or not; else "Booked" when booked; pending says nothing.
  - Last message, two lines.
  - Trailing: the stamp, then the pin mark (gold push pin; decorative, the row's label says "Pinned") and the tally count when unread.
- Footer: a spinner while a page loads; "Try again" after a page failed.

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
  - All → `state=all`, so closed conversations stay reachable and read "Closed".
  - Unread → `unread=true`: open threads only, like the unread count.
  - Pinned → `pinned=true` alone, no `state`: the server's pinned list already holds closed pinned threads, newest pin first.
  - A search adds `q` (trimmed, at most 100) and changes none of the above.
- Tap a row → `/threads/[id]`.
- Long press a row → a menu with "Pin conversation" / "Unpin". The screen reader gets the same as a row action. The row moves at once; only its pin fields change (`applyPinFields`): from the server's answer, or back as they were on failure, with an error toast (no toast on success). So neither undoes a later change to the row. Pinned also from the chat's options sheet.
- Mark all as read → `POST /threads/mark-all-read`. Every count goes to 0 (the Unread tab empties and stops paging), the app-icon badge is re-synced (`syncAppBadge`), a toast says "All caught up", or "Nothing unread. You're up to date." when `count` is 0. The rows on screen are already right, so nothing is read again unless the request dropped a list or page answer in flight (see Notes).

## Notes
- Order is the server's: pinned first (newest pin first), then the newest message. The client keeps it after a local pin (`compareInbox`). An unpinned row that sorts past the last loaded row while more pages remain leaves the list on purpose (also in All): it can't be placed among rows not loaded yet, and a later page brings it back in its place (its cursor carries the position).
- Only the newest request paints (request sequence, as in discover). A pin or mark all as read bumps the sequence too, so a list or page answer already in flight can't bring back what it changed. Only when one was dropped is the list read again, as deep as it is loaded (`reloadLimit`: the loaded count, at least one page, at most the server's 50), so someone up to 50 rows down keeps their rows and their place; past 50 the list is cut back to the first 50 and later pages load again on scroll.
- Pages: in-flight ref lock, dedupe by id, a page is dropped if a newer list replaced the one it belongs to, and a page is never asked for with the old list's cursor after the tab or search changed. `onEndReached` also fires when the first page doesn't fill the screen.
- The cursor is opaque (`inboxPageFailure`):
  - A page refused as a stale cursor (400 `VALIDATION_FAILED` "Invalid pagination cursor") restarts the list from page 1, quietly, once per list (reusing `isStaleSearchCursor`).
  - A second refusal stops paging.
  - Any other failure keeps the cursor but isn't asked again until "Try again" or a refresh.
- `totalUnreadCount` covers all open threads whatever the filter; every response, pages included, refreshes it.
- No "You:" prefix on the preview: `ThreadView` carries no sender for the last message.
