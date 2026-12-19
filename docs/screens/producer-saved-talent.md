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
- Empty: illustration, "No saved talent yet" / "Tap the bookmark on a profile to keep it here." + "Browse talent" (to the Talent tab).
- Pull to refresh; footer spinner while the next page loads. A failed refresh or page keeps the list on screen.

## Actions & navigation out
- Load, refresh, every focus → `listSavedTalent({ limit: 20 })` → `GET /v1/producers/me/saved-talent`. Reading on focus means a save or unsave on a profile shows when the producer comes back.
- Near the end → the next page with `cursor`; pages are deduped by talent id.
- Tap a row → `/profiles/talent/[id]`. A profile that went away since the list loaded shows the profile route's own not-found / unavailable state.
- Remove from saved, three ways: swipe the row toward its start edge (left in English, right in Arabic; the other direction does nothing), the "Remove from saved" VoiceOver / TalkBack action, or a long press (menu with "Remove from saved").
  - Optimistic: the row goes at once and `DELETE /v1/talents/:id/save` is sent. A failure puts the row back where it was and shows the error toast ("Couldn't remove this talent from your saved list. Try again.").
  - On success an info toast "Removed <name> from saved" with **Undo**. Undo puts the row back in place and sends `POST /v1/talents/:id/save`; a failure takes it out again with the save error (409 `SAVED_TALENT_LIMIT` reads "You've saved as many talent as you can…").

## Notes
- List logic is pure and unit-tested: `src/lib/saved-talent.ts` (reducer: first page, next page with a stale-cursor guard, hide / removed / unhide for the optimistic remove, restore for Undo; swipe offset and commit). The swipe uses the project board's thresholds (`BOARD_SWIPE`, `claimsSwipe`).
- Rows waiting on a DELETE are hidden, not dropped, so a rollback is exact; a reload waits for every save / unsave in flight so it can't bring a removed row back.
- While a row holds a swipe the list stops scrolling (iOS would otherwise scroll and swipe at once). Reduce Motion: no slide out or spring back.
- Blocked, hidden and deleted profiles are left out by the server; nothing to filter on the client.
