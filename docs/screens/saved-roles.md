# Saved roles (talent)

**Route:** `/saved` · **File:** `app/saved.tsx`
**Who sees it:** signed-in talent. A pushed screen; Back returns to Roles (or lands there on a cold start).

## Purpose
The roles the talent bookmarked.

## Entry points
- The Saved roles bar item on the Roles tab.
- Retired saved-search links and notices (`SAVED_SEARCH_MATCH`, `/saved?seg=searches`, `/saved-searches/*`) land here (`src/lib/notice-route.ts`, `app/saved-searches/*`).

## UI structure
- **Navigation bar** (`NativeHeader`): system Back and "Saved roles".
- **Roles**: newest save first, as tiles in two columns (`RoleTile`); then a "Closed" header with "Remove all" and the closed roles, labelled, never hidden. Unsaving (the tile's bookmark) turns the tile into an Undo line.

## States
- Spinner; error with Retry; empty: the "next scene" art, "No saved roles yet", the hint, "Browse roles".
- Pull to refresh; pages load as the list scrolls.

## Actions & navigation out
- `listSavedRoles` (paged). Unsave is held back for the undo window and sent when it runs out or the screen loses focus (`src/lib/saved-roles.ts`).
- Tile → `/roles/[id]`; Browse roles → the Roles tab.
