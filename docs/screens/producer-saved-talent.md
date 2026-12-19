# Saved talent (producer)

**Route:** `/saved-talent` · **File:** `app/saved-talent.tsx`
**Who sees it:** signed-in producers only (`withProducerRoute`; a talent who deep-links here lands on their own home)

## Purpose
The talent a producer bookmarked (talent profile phase, M4; backend B5). Newest save first. The talent never sees who saved them.

## Entry points
- The bookmark at the end of the Talent tab's title row (`app/(tabs)/discover.tsx`), the same spot the talent's Roles tab keeps its Saved. It shows in every state of that tab, since a producer can save from any profile they open.
- Saving happens on the talent profile (`/profiles/talent/[id]`): the Save button in its floating action bar.

## UI structure
- Native header "Saved talent", back to the Talent tab.
- Plain list of rows on solid `surface`, hairline separators inset to the text. Each row (`src/screens/saved/SavedTalentRow.tsx`): round headshot (52, initials until there is a photo), name with the verified check, "Actor · 25–34" and "Cairo · Active today" from `src/lib/talent-card.ts` (the Talent grid's words), drill-in chevron. One button with the Talent card's spoken label. Lines wrap at large text sizes.
- No glass: nothing floats here.

## States
- Loading: centered spinner.
- Error (first load only): the API error line ("Couldn't load your saved talent. Try again." as the fallback) + "Try again".
- Empty: illustration, "No saved talent yet" / "Tap the bookmark on a profile to keep it here." + "Browse talent" (to the Talent tab). A 404 on the list (no producer profile yet) is this empty state too.
- Nothing visible but more pages left (every loaded row removed): footer spinner and the next page loads, not the empty state.
- Pull to refresh; footer spinner while the next page loads. A failed page shows a footer "Couldn't load your saved talent. Try again." with a "Try again" button (no automatic retry loop). A failed reload keeps the list on screen.

## Actions & navigation out
- Load, refresh, every focus → `listSavedTalent({ limit: 20 })` → `GET /v1/producers/me/saved-talent`. Reading on focus means a save or unsave on a profile shows when the producer comes back.
  - Reloads are numbered; an answer older than one already applied is dropped.
  - The fresh first page is merged into what is loaded: it replaces the rows up to its own last row (a row missing inside that range goes), and the older rows after it and their cursor stay, so a focus reload doesn't cut a long list back to page one.
- Near the end → the next page with `cursor`; pages are deduped by talent id.
- Tap a row → `/profiles/talent/[id]`. A profile that went away since the list loaded shows the profile route's own not-found / unavailable state.
- Remove from saved, three ways: swipe the row toward its start edge (left in English, right in Arabic; the other direction does nothing), the "Remove from saved" VoiceOver / TalkBack action, or a long press (menu with "Remove from saved").
  - The house delete-with-Undo (`src/lib/deferred-commit.ts`, the same as Saved searches): the row goes at once and an info toast "Removed <name> from saved" offers **Undo**. The `DELETE /v1/talents/:id/save` is sent only when the window closes (`UNDO_COMMIT_DELAY_MS`).
  - Undo cancels it; nothing is sent. Removing the same talent again starts a fresh window.
  - A failed DELETE brings the row back where it was with the error toast ("Couldn't remove this talent from your saved list. Try again.").
  - A second remove of a row already on its way out is ignored.

## Notes
- List logic and the remove coordination are pure and unit-tested in `src/lib/saved-talent.ts`: the reducer (numbered reloads, first-page merge, next page with a stale-cursor guard, hide / unhide / removed) and `createSavedTalentRemover` (deferred commit, Undo, double-remove guard).
- Hidden rows stay in the list's state until their DELETE succeeds, so a rollback is exact and a reload can't show them. Rows waiting on an Undo window are also hidden by the scheduler's `isPending`, so this screen opened again inside the window doesn't show them. A reload sent before a DELETE succeeded leaves that row out of its answer; one sent after is trusted (the talent may have been saved again on a profile).
- Known gap: if the screen is closed and opened again inside the window, the row stays hidden while the window runs, but once that DELETE lands the reopened screen only drops it at its next reload. If that DELETE fails, the row shows again there.
- The swipe uses the shared thresholds in `src/lib/swipe.ts` (`BOARD_SWIPE`, `claimsSwipe`, re-exported by `project-board.ts`). The swipe row itself is a sibling of the board's, not a shared component yet; extracting one is a later cleanup.
- While a row holds a swipe the list stops scrolling (iOS would otherwise scroll and swipe at once). Reduce Motion: no slide out or spring back.
- Blocked, hidden and deleted profiles are left out by the server; nothing to filter on the client.
- Hidden (pending) rows still count toward the server's 500 cap until their DELETE is sent; raised with the backend.
