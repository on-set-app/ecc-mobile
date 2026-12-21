# Project settings (producer)

**Route:** `/projects/[id]/settings` · **File:** `app/projects/[id]/settings.tsx`
**Who sees it:** The owning producer.

## Purpose
Everything done *to* a project rather than with its applicants: edit it, its dates and roles, finish it, archive it, or delete a draft (UI/UX step 4a, prototype "projectSettings"; archive and finish per backend UX B3b).

## Entry points
- The round "…" and the Manage project row on Project details; "Project settings" in the board's "…" menu.

## UI structure
- Page header: round Back, "Project settings".
- Facts card: Project (title) and Status (tag; Archived for a draft with `archivedAt`).
- **Actions** (when editable: live, draft or needs changes): Edit project → `/projects/new?id=`; Dates and location → logistics (`mode=edit` when live); Add a role (when the add window is open); Edit roles (when roles are editable). The marked spot for **Project team** (UI/UX step 8) ends this list.
- **Project status**: Finish project (live, or a draft or needs-changes project that was ever published, `firstPublishedAt`), Archive project (live only); an archived draft's footer says it is hidden and how to publish again.
- Delete draft (danger), only for a draft never published.

## Actions
- **Finish** → `POST /projects/:id/close`; **Archive** → `POST /projects/:id/archive` (`src/lib/project-client.ts`). Both first read the project's active bookings and, if any are ISSUED or ACCEPTED, show who is in the way instead of asking. Otherwise a confirm sheet; done, a toast and the Projects tab on Finished or Drafts.
- Refusals (`src/lib/project-lifecycle.ts`): `409 PROJECT_HAS_LIVE_BOOKINGS` names the bookings (count and blockers, or a plain sentence when the payload is unreadable); `409 PROJECT_INVALID_TRANSITION` is a toast, then the screen re-reads the project; anything else is the server's message.
- Delete draft → `DELETE /projects/:id`, then the Drafts shelf.

## Notes
- Rows are offered where the server would take them; the server stays the authority. `archivedAt` and `firstPublishedAt` are optional keys: an older server shows no archived drafts and offers Finish on live projects only.
