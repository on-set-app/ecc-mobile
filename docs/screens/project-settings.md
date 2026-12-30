# Project settings (producer)

**Route:** `/projects/[id]/settings` · **File:** `app/projects/[id]/settings.tsx`
**Who sees it:** The owning producer, and team editors for the edit rows (UX phase B6).

## Purpose
Everything done *to* a project rather than with its applicants: edit it, its dates and roles, finish it, archive it, or delete a draft (UI/UX step 4a; archive, and finishing a draft, per backend UX B3b).

## Entry points
- The round "…" and the Manage project row on Project details; "Project settings" in the board's "…" menu. All three are hidden when nothing here applies (a project in review, or a finished one): `hasProjectSettings`.

## UI structure
- Navigation bar: system Back, "Project settings".
- Facts card: Project (title) and Status (tag; Archived for a draft with `archivedAt`, Finished for a CLOSED project).
- **Actions** (when editable: live, draft or needs changes): Edit project → `/projects/new?id=`; Dates and location → logistics (`mode=edit` when live); Add a role (when the add window is open); Edit roles (when roles are editable). The marked spot for **Project team** (UI/UX step 8) ends this list.
- **Project status**: Finish project (live; or, from a server that sends the `archivedAt` key, a draft or needs-changes project that was ever published, `firstPublishedAt`, or is archived), Archive project (live, from a server that sends the `archivedAt` key); an archived draft's footer says it is hidden and how to publish again.
- Delete draft (danger), only for a draft or needs-changes project never published and not archived (`isDeletableDraft`).

## Actions
- **Finish** → `POST /projects/:id/close`; **Archive** → `POST /projects/:id/archive` (`src/lib/project-client.ts`). Both first read the project's active bookings and, if any are ISSUED or ACCEPTED, show who is in the way instead of asking. Otherwise a confirm sheet; done, a toast and the Projects tab on Finished or Drafts.
- Refusals (`src/lib/project-lifecycle.ts`): `409 PROJECT_HAS_LIVE_BOOKINGS` names the bookings (count and blockers, or a plain sentence when the payload is unreadable). `409 PROJECT_INVALID_TRANSITION` re-reads the project: if its status changed, the toast says it changed meanwhile; if not, that it can't be finished (or archived) yet; then the screen shows it as it is. A `404` (the project is gone, or a server without the route) is localized copy. Anything else goes through the shared API error copy, never raw server English.
- Delete draft → `DELETE /projects/:id`, then the Drafts shelf.

## Project team (B6)
- Each row also needs the caller's permission (`src/lib/project-lifecycle.ts`): Edit project and Dates and location need `PROJECT_EDIT`, the role rows `ROLE_EDIT`, Finish and Archive `PROJECT_CLOSE` and Delete `PROJECT_DELETE` (the owner's alone). A project without `myPermission` (an older server) is the caller's own. With nothing to offer (a Reviewer or Viewer), the entry points are hidden (`hasProjectSettings`).
- A `403 PROJECT_PERMISSION_DENIED` / `PROJECT_OWNER_UNAVAILABLE` on Finish, Archive or Delete says the shared calm line ("Your role on this project doesn't allow that.") and reads the project again.

## Notes
- Rows are offered where the server would take them; the server stays the authority. `archivedAt` and `firstPublishedAt` are optional keys. A server that predates B3b never sends the `archivedAt` key (a B3b server sends it, null or a date, on every project), so without it the screen offers no Archive and Finish on live projects only, as that server closes nothing else.
