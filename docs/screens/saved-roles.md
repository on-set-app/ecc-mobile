# Saved roles (talent)

**Route:** `/saved` · **File:** `app/saved.tsx` (Searches: `src/screens/saved/SavedSearchesSegment.tsx`)
**Who sees it:** signed-in talent. A pushed screen; Back returns to Roles (or lands there on a cold start).

## Purpose
The roles the talent bookmarked, and their saved searches.

## Entry points
- The Saved roles round button in the Roles tab's header.
- `?seg=searches`: the saved-search match notification and the "Open" action after saving a search.

## UI structure
- **Header in the page**: round Back and "Saved roles".
- `Segment`: Roles / Searches.
- **Roles**: newest save first, as tiles in two columns (`RoleTile`); then a "Closed" header with "Remove all" and the closed roles, labelled, never hidden. Unsaving (the tile's bookmark) turns the tile into an Undo line.
- **Searches**: the saved searches, each opening the Roles tab with its filters.

## States
- Spinner; error with Retry; empty: the "next scene" art, "No saved roles yet", the hint, "Browse roles".
- Pull to refresh; pages load as the list scrolls.

## Actions & navigation out
- `listSavedRoles` (paged). Unsave is held back for the undo window and sent when it runs out or the screen loses focus (`src/lib/saved-roles.ts`).
- Tile → `/roles/[id]`; Browse roles → the Roles tab.
