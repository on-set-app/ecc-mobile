# Project details (producer)

**Route:** `/projects/[id]` (dispatcher, `app/projects/[id]/index.tsx`) and `/projects/[id]/details` · **View:** `src/screens/projects/ProjectOverview.tsx`
**Who sees it:** The owning producer, and team members (B6).

> `/projects/[id]` reads the project once and dispatches. A PUBLISHED or CLOSED project with roles opens on its **applicants board** (`src/screens/projects/board/ProjectBoard.tsx`, UI/UX step 4b); its "…" menu holds the list controls, schedule, client links, Project details and **Project settings** (not on a finished project, where settings has nothing to offer). Every other project (drafts, archived drafts, in review, needs changes, live without roles) opens on the details view below, which is also `/projects/[id]/details` from the board.
>
> **The applicants board** has the native navigation bar: system Back, the role as a title that opens the role menu (more than one role), and a "…" bar item. Under the facts, one scrolling row of five segments: New, Shortlist, Offers, Booked and Rejected (the Not this time folder: rejected and withdrawn). Cancelled and declined offers stay in "…". On the Shortlist, a **Casting actions** section offers "Compare shortlisted talent" (2–4 of one role; otherwise it starts select mode). Select mode swaps the title for the count and Done, and the select toolbar becomes the bottom bar. Swipe actions, bulk actions and notes are unchanged.
>
> **An archived draft's applicants stay reachable.** It opens on its details (its next step is to submit again or finish), and its Roles list opens the board (`board=1`, `hasApplicantsBoard`). The board says the project is archived and that shortlisting and offers wait until it is live again; the applicant screen disables Shortlist and Make an offer with the same reason (Shortlist through `projectAcceptsCastingActions`, which is false for an archived draft; Make an offer through `isArchivedDraft`, so a closed call keeps it). Its board's "…" leaves out client links, and Project details goes back to the details it came from. The Rejected count moves with a Not this time swipe, like New and Shortlist.

> **Project team (B6).** The board's "…" adds Project team and the overview a Project team row first under Manage project (`/projects/[id]/team`), both only when the server sends `myPermission` (older servers have no teams; a missing `myPermission` is the owner). A member sees only what their `myPermission` allows (`src/lib/project-team.ts`, `projectAllows`; `src/lib/project-lifecycle.ts`, the `may…` helpers): edits, roles and Reopen applications need Editor; Submit needs Editor, and on an archived draft the owner (an editor reads "Only the project's owner can publish it again." and gets no Submit in the dock); Finish, Archive and Delete need the owner; client links need Editor. Project settings shows only when it has something for the caller (`hasProjectSettings`), so a Reviewer or Viewer has no "…" and no settings row. Row triage (swipe, long press) shortlists for a Reviewer too (their drag toward Not this time rubber-bands to a fifth of the row, `swipeTravel`, and springs back); Not this time there, and in Select mode's toolbar, needs decide (Editor), so a Reviewer's Select mode offers Compare alone. The New and Shortlist hints show only to whoever may act on them.

## Purpose
Read view and DRAFT re-entry hub for one project (UI/UX step 4a).

## UI structure
- Navigation bar (`ProjectPage`): system Back, "Project details", a "…" bar item that opens Project settings (hidden in review and once finished: `hasProjectSettings`).
- The project: the project-type tile and the status tag (Live green; Archived for a draft with `archivedAt`), the title, "Type · dates · place", and one status sentence (closes on a date; in review; archived and how to publish again).
- Needs changes (REJECTED): a card with the moderator's reason and "Try again" → logistics.
- Reopen applications card, only when the deadline sweep closed roles.
- Draft steps (DRAFT): Project, Dates & location, Roles, each done or missing, each opening its step.
- **Roles** section with a trailing "Add role" (when roles can be added): "All applicants" with the funnel once the call has been out (live, closed or archived), then each role with its brief and funnel; a footer says why Add role is gone.
- **Project brief** section: the description in a card.
- Details: application deadline and the private address.
- **Manage project**: Project team (B6, when the server has teams), Project settings (when it has something to offer), client links (live or closed). Hidden when it would be empty.
- A draft's one committing action is a button in the page, under the status: the next missing step, or "Submit for review".

## States
- Loading spinner; error (first load only) with Back; focus refreshes keep the data.

## Actions & navigation out
- Load: `GET /projects/:id` and `/stats` on focus; client links for live or closed projects.
- Role rows → the board on that role (or the role builder on a draft that was never out; an archived draft's rows open its board, and its roles stay editable from Project settings → Roles); Add role → role builder; steps → their screens; Project settings → `/projects/[id]/settings`.

## Guardian-managed minors (B7)
- While the guardian switch is on, an applicant row for a guardian-managed child leads its meta line with "Guardian-managed". On a role for guardian-managed minors that replaces the danger "Minor" warning; on any other role the warning stays beside it.
