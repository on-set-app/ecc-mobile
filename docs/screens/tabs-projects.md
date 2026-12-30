# Projects (producer home)

**Route:** `/(tabs)/projects` (`?segment=live|drafts|finished` opens that shelf once) · **File:** `app/(tabs)/projects/index.tsx`
**Who sees it:** signed-in producers (tab hidden for talent; talent deep-links see a placeholder)

> **Project team (B6).** While the producer has pending project invitations, a row "N project invitations" above the list opens `/project-invites`; the count is read with the list (pull to refresh waits for it) and a failed read hides the row. Projects the producer joined are listed too; their card adds "Shared by {company} · {role}".

## Purpose
The producer's home: what needs them now, their projects on three shelves, and the way to start a new one (UI/UX step 4a).

## Entry points
- "Projects" tab (producer tab bar).
- Project settings after Finish, Archive or Delete draft (`dismissTo` with `?segment=finished|drafts`).
- Deep-link as talent → `NotProducerView` placeholder (no redirect).

## UI structure
- Navigation bar (`NativeHeader`): large title "Projects" (collapsing on scroll), the notification bell and "+" as bar items ("+" hidden on the empty state).
- Verification banner or pending note when the producer's account is not verified yet.
- **Needs you** (`Section` + `ListGroup`, `src/screens/producer/ProducerToday.tsx`): up to three rows (new applicants, offers waiting, a shoot coming up or bookings to mark complete). A slot is held open on the first load.
- `Segment` Live · Drafts · Finished with counts (`src/lib/project-segments.ts`).
- One card row per project (`src/screens/projects/ProjectRow.tsx`): the project-type tile, the title with an amber "N new", "Type · dates · place", the funnel sentence once the call has been out, a status tag where the shelf does not say it (drafts shelf: Draft, In review, Action needed, **Archived** for a draft with `archivedAt`), and a chevron. Cards draw the veil, never their own glass.
- **Create a project** section with a secondary "New project" button.

## States
- Session hydrating: centered spinner. Not producer: "For producers" view.
- Loading spinner; error (first load only) with Try again; later failures keep the data.
- Empty (no projects): illustration, "Post your first project" and a primary "New project".
- Empty shelf: illustration and a line per shelf.

## Actions & navigation out
- Refresh on focus and pull: `GET /projects/me`, `GET /projects/me/stats`, the producer profile and verification reads; Needs you after the list paints.
- Card → `/projects/[id]`; Needs you row → the board on the right segment, or `/bookings/[id]`.
- "+" and New project → `/projects/new`; bell → notifications.
