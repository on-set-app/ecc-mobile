# Roles (talent)

**Route:** `/(tabs)/explore` · **File:** `app/(tabs)/explore/index.tsx`
**Who sees it:** signed-in talent (the "Roles" tab).

## Purpose
Find open roles, and keep an eye on the ones the talent was invited to or applied to.

## Entry points
- The "Roles" tab; Today's "See all"; "Browse roles" on empty states.

## UI structure
- **Navigation bar** (`NativeHeader`, the tab's own stack): large title "Roles", collapsing on scroll, with two bar items: Saved roles (bookmark; the count is in its label) → `/saved`, and Filters (on All only; its slot stays empty elsewhere so Saved does not move; filters glyph; a count badge while filters are on, and the count in its label) → the filter sheet.
- `SearchField`: "Search roles, projects…" (debounced; applied from 2 characters).
- `Segment`: All / Invited / Applied.
- Two quiet links: My applications → `/my-applications`, Invitations → `/invitations` ("Invitations · N" once the Invited segment has read them; no read of its own).
- **All**: Best match / Newest chips and "Save search" (with a search or filters on); then the open roles as **tiles in two columns** (`RoleTile` on `Tile`): the cover (or the project type's art), "role · project", "talent type · city", and one meta line: closed / ended, else the talent's application status, else the fee with a near deadline ("2 days left") or the match tier, else "Open role". The bookmark sits in the tile's corner.
- **Invited** / **Applied** (`RolesSegmentList`): the pending invitations (`InvitationCard`) and the newest applications (`ApplicationRows`), narrowed by the search text on the device (typing there does not re-read the All feed; All applies the text on return). Pull to refresh; they also re-read when booking data changes.

## Filter sheet ("Filter roles")
`RoleFilterSheet` on the shared `FormSheet`: Cancel, "Apply filters". Sections: type of talent, pay, project type, governorate, gender; "Clear filters" at the end. A marked place in the file waits for the appearance and level criteria (eyes, hair, build, size, levels); they are not built yet.

## States
- Feed: spinner; error with Retry; empty: "No open roles…" or, with a search / filters, the no-results line with Clear and Save search.
- Best match ranks within a bounded window; a footnote says so at the end of the list.
- Invited / Applied: spinner; error with Retry; empty lines, or "Nothing matches …" with a search typed.

## Actions & navigation out
- `listOpenRoles({ sort, q, filters, cursor, limit: 20 })` on focus; pull to refresh; paginate on end reached (ref-locked, deduped by id).
- Bookmark → `saveRole` / `unsaveRole` (optimistic); saved count from `listSavedRoles`.
- Invited → `listMyInvitations({ limit: 50 })` (PENDING only); Applied → `listOwnApplications({ limit: 50 })`.
- Tile → `/roles/[id]`; invitation View role → `/roles/[id]`; application row → `/my-applications/[id]`.
