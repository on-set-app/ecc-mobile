# Discover (producer talent search)

**Route:** `/(tabs)/discover` · **File:** `app/(tabs)/discover.tsx`
**Who sees it:** signed-in producers only (tab hidden for talent; talent deep-links are bounced)

## Purpose
Producer-side talent browse: cursor-paginated list of talent profiles sorted by last-active, with a filter sheet. Gated server-side until the producer's first project is approved.

## Entry points
- "Discover" tab (producer tab bar)
- Deep-link: a signed-in non-producer is redirected to `/` via `router.replace`

## UI structure
- Header: large title "Talent" with a bookmark bar item (`BarGlyphButton`, no selected state) at the row's end (label "Saved talent") that pushes [Saved talent](producer-saved-talent.md) (`/saved-talent`); shown in every state (loading, locked, error, list). Then the name search field and the Filters chip row.
- Applied-filter chip row (each chip labeled "X ×"; tap removes that filter)
- `FlatList` of `TalentRowCard` rows: `Avatar` (56, photo or initials), display name + "Verified" tag, rating line "★ 4.5 (12)" (hidden until first rating), meta line (up to 2 categories · age bucket · city/governorate · height), last-active line ("Active today" / "Active this week" / "Active this month" / "Inactive"), drill-in chevron
- Owns `TalentSearchFilterSheet` modal (category, gender, governorate, age min/max, open-to-travel)

## States
- Loading/idle: centered spinner
- Locked (403 code `PRODUCER_NOT_APPROVED_FOR_SEARCH`): "Talent search opens after your first project" + body + "Create a project" button → `/projects/new`
- Error (first load only): "Could not load talents." + message + "Try again"
- Empty: with filters — "No talents match these filters." + "Clear filters" ghost button; without — "No talent profiles yet." / "Check back as new talents join ECC."
- Pull-to-refresh; footer spinner while paginating

## Actions & navigation out
- Refresh / paginate / filter → `searchTalent({ ...filters, cursor?, limit: 20 })` → `GET /v1/talents` (PRODUCER-gated)
- Tap row → `/profiles/talent/[id]`
- Bookmark in the title row → `/saved-talent`
- "Filter" → opens filter sheet; Apply resets list and refetches (previous results discarded)

## Notes
- Loading state is driven by `hasLoadedRef` (not `load.status`) in the focus effect to avoid a double-fetch re-fire loop on retry.
- `loadMore` appends deduped by talent id (ready-first ranking can move a talent between pages) and drops a page whose cursor no longer matches.
- A page refused with 400 `VALIDATION_FAILED` (a cursor from before ready-first ranking) restarts the search from page 1 quietly, once per search (`src/lib/talent-search-cursor.ts`); any other page failure stays silent (pull to refresh).
- Locked state is detected via `ApiError.code`, so it renders an explanation instead of an error toast.

## Guardian-managed minors (B7)
- While the guardian switch is on, a guardian-managed child's card adds a "Guardian-managed" line (and says it in the card's spoken label). Never the guardian's name.
