# Project applications (producer triage list)

**Route:** `/projects/[id]/applications` · **File:** `app/projects/[id]/applications.tsx`
**Who sees it:** The owning producer of a PUBLISHED project.

## Purpose
Folder-segmented list of all applications to one project, with inline quick-triage (shortlist/pass) on SUBMITTED rows.

## Entry points
- "Applications" CTA in the PUBLISHED banner on `/projects/[id]`.

## UI structure
- Header: back ("Back", `safeBack` → `/(tabs)/projects`).
- Title "Applications" + `Segment` with four folders: "To review" / "Shortlist" / "Booked" / "No" (keys `to_review | shortlist | booked | no`).
- Rows (tappable Surface cards): 56pt Avatar, name, meta (gender · age · city, governorate), highlight-skill Tags, forward chevron. SUBMITTED rows additionally show a quick-action row: [Shortlist (primary, sm)] [Pass (ghost, sm)].

## States
- Loading spinner; error: message card (and a server-error toast fires on every failed refresh, even after first load — unlike most screens).
- Empty folder: "No applications yet for this project."
- Rows without a `talent` payload render nothing (defensive).
- Per-row busy lock (`busyId`) — one mutation at a time; the acting row's button spins.

## Actions & navigation out
- Load: `GET /projects/:id/applications?folder=<f>&limit=20` on focus and whenever the segment changes.
- Quick shortlist: `POST /applications/:id/shortlist` then refetch the current folder.
- Quick pass: `POST /applications/:id/reject` then refetch.
- Row tap → `/applications/[id]` (full detail with book/tape flows).

## Notes
- `nextCursor` is stored but there is no load-more UI — only the first 20 per folder are shown.
- Folder i18n keys are derived by PascalCasing the snake_case folder (`to_review` → `applications.folderToReview`).
- Quick actions mirror the detail screen's semantics; a successful shortlist makes the row leave the "To review" folder on refetch.
