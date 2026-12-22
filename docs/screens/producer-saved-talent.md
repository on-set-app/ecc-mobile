# Saved talent (producer)

**Route:** `/saved-talent` · **File:** `app/saved-talent.tsx`
**Who sees it:** signed-in producers only (`withProducerRoute`; a talent who deep-links here lands on their own home)

## Purpose
The talent a producer bookmarked (talent profile phase, M4; backend B5). Newest save first. The talent never sees who saved them.

## Entry points
- The round bookmark in the Talent tab's header (`app/(tabs)/discover.tsx`). It shows in every state of that tab, since a producer can save from any profile they open.
- Saved talent in the producer account's Your account group.
- Saving happens on the talent profile (`/profiles/talent/[id]`): the Save button in its floating action bar.

## UI structure
- Page header (`ProjectPage`): round Back (to the Talent tab with no history), "Saved talent".
- Plain list of rows on solid `surface`, hairline separators inset to the text. Each row (`src/screens/saved/SavedTalentListRow.tsx`): round headshot (52, initials until there is a photo), name with the verified check, "Actor · 25–34" and "Cairo · Active today" from `src/lib/talent-card.ts` (the Talent grid's words), drill-in chevron. One button with the Talent card's spoken label. Lines wrap at large text sizes.
- No glass: nothing floats here.

## States
- Loading: the shared page state's spinner.
- Error (first load only): the shared page state, the API error line ("Couldn't load your saved talent. Try again." as the fallback) + "Try again".
- Empty: illustration, "No saved talent yet" / "Tap the bookmark on a profile to keep it here." + "Browse talent" (to the Talent tab). Shown only when nothing is visible and no cursor is left. A 404 on the list (no producer profile yet) is this empty state too.
- Nothing visible but a cursor left (every loaded row removed): footer spinner and the next page loads by itself, re-checked whenever the cursor moves or a load ends. After 3 pages in a row that add nothing it stops and offers Try again.
- Footer spinner while a page loads. A failed page shows a footer "Couldn't load your saved talent. Try again." with a "Try again" button (no automatic retry). A failed reload keeps the list on screen.

## Actions & navigation out
- Reloads replace the list (`GET /v1/producers/me/saved-talent`). They are numbered, and an answer older than one already applied is dropped, as is a next page asked for before the newest reload landed.
  - First load and pull to refresh: page one (`limit: 20`).
  - Every focus: as many rows as are loaded, read one page after another in the largest pages the contract allows (`limit: 50`) until that many are in or the list ends. A save or unsave made on a profile shows wherever the row was (a row unsaved past page one goes; a talent saved again moves to the top, once), and the scroll position holds.
- Near the end → the next page (`limit: 20`) with `cursor`; pages are deduped by talent id.
- Tap a row → `/profiles/talent/[id]`. A profile that went away since the list loaded shows the profile route's own not-found / unavailable state.
- Remove from saved, three ways: swipe the row toward its start edge (left in English, right in Arabic; the other direction does nothing), the "Remove from saved" VoiceOver / TalkBack action, or a long press (menu with "Remove from saved").
  - The house delete-with-Undo (`src/lib/deferred-commit.ts`, the same as Saved searches): the row goes at once and an info toast "Removed <name> from saved" offers **Undo**. The `DELETE /v1/talents/:id/save` is sent only when the window closes (`UNDO_COMMIT_DELAY_MS`).
  - Undo cancels it; nothing is sent. Removing the same talent again starts a fresh window.
  - A failed DELETE brings the row back with the error toast ("Couldn't remove this talent from your saved list. Try again.").
  - A second remove of a row already on its way out is ignored; a refused swipe slides the row back.

## Notes
- List logic is pure and unit-tested in `src/lib/saved-talent.ts`: the reducer (numbered reloads that replace the list, next pages tied to the reload they started under, restore in save order), `fetchSavedTalentRows` (the focus reload), the paging decisions (`shouldAutoLoadMore`, `savedTalentFooter`, `showsEmptyState`) and `createSavedTalentRemovals`.
- The removals are one store for the app (module level in the screen file), read with `useSyncExternalStore`. Every mount sees the same hidden rows, so this screen opened again inside an Undo window hides the row, shows it at once on Undo, and keeps it gone once the DELETE lands. A reload stamped before a DELETE succeeded leaves that row out; a later one is trusted (the talent may have been saved again on a profile).
- A returning row that is no longer in the list (pull to refresh read only page one) is put back in save order when its place is inside the loaded rows; past them it arrives with its page.
- The swipe uses the shared thresholds in `src/lib/swipe.ts` (`BOARD_SWIPE`, `claimsSwipe`, re-exported by `project-board.ts`). The swipe row itself is a sibling of the board's, not a shared component yet; extracting one is a later cleanup.
- While a row holds a swipe the list stops scrolling (iOS would otherwise scroll and swipe at once). Reduce Motion: no slide out or spring back.
- Blocked, hidden and deleted profiles are left out by the server; nothing to filter on the client.
- Hidden (pending) rows still count toward the server's 500 cap until their DELETE is sent; raised with the backend.
