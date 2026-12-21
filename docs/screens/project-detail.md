# Project details (producer)

**Route:** `/projects/[id]` (dispatcher, `app/projects/[id]/index.tsx`) and `/projects/[id]/details` · **View:** `src/screens/projects/ProjectOverview.tsx`
**Who sees it:** The owning producer.

> `/projects/[id]` reads the project once and dispatches. A PUBLISHED or CLOSED project with roles opens on its **applicants board** (`src/screens/projects/board/ProjectBoard.tsx`, UI/UX step 4b); its "…" menu holds the list controls, schedule, client links, Project details and **Project settings** (not on a finished project, where settings has nothing to offer). Every other project (drafts, archived drafts, in review, needs changes, live without roles) opens on the details view below, which is also `/projects/[id]/details` from the board.
>
> **The applicants board** draws its header in the page: round Back, the role as a title that opens the role menu (more than one role), and a round "…". Under the facts, one scrolling row of five segments: New, Shortlist, Offers, Booked and Rejected (the Not this time folder: rejected and withdrawn). Cancelled and declined offers stay in "…". On the Shortlist, a **Casting actions** section offers "Compare shortlisted talent" (2–4 of one role; otherwise it starts select mode). Select mode swaps the title for the count and Done, and the select toolbar becomes the bottom bar. Swipe actions, bulk actions and notes are unchanged.
>
> **An archived draft's applicants stay reachable.** It opens on its details (its next step is to submit again or finish), and its Roles list opens the board (`board=1`, `hasApplicantsBoard`). The board says the project is archived and that shortlisting and offers wait until it is live again; the applicant screen disables Shortlist and Make an offer with the same reason (Shortlist through `projectAcceptsCastingActions`, which is false for an archived draft; Make an offer through `isArchivedDraft`, so a closed call keeps it). Its board's "…" leaves out client links, and Project details goes back to the details it came from. The Rejected count moves with a Not this time swipe, like New and Shortlist.

## Purpose
Read view and DRAFT re-entry hub for one project (UI/UX step 4a).

## UI structure
- Page header (`ProjectPage`): round Back, "Project details", a round "…" that opens Project settings (hidden in review and once finished: `hasProjectSettings`).
- The project: the project-type tile and the status tag (Live green; Archived for a draft with `archivedAt`), the title, "Type · dates · place", and one status sentence (closes on a date; in review; archived and how to publish again).
- Needs changes (REJECTED): a card with the moderator's reason and "Try again" → logistics.
- Reopen applications card, only when the deadline sweep closed roles.
- Draft steps (DRAFT): Project, Dates & location, Roles, each done or missing, each opening its step.
- **Roles** section with a trailing "Add role" (when roles can be added): "All applicants" with the funnel once the call has been out (live, closed or archived), then each role with its brief and funnel; a footer says why Add role is gone.
- **Project brief** section: the description in a card.
- Details: application deadline and the private address.
- **Manage project**: Project settings (when it has something to offer), client links (live or closed), and the marked spot for Project team (UI/UX step 8). Hidden when it would be empty.
- A draft's one committing action is the floating dock: the next missing step, or "Submit for review".

## States
- Loading spinner; error (first load only) with Back; focus refreshes keep the data.

## Actions & navigation out
- Load: `GET /projects/:id` and `/stats` on focus; client links for live or closed projects.
- Role rows → the board on that role (or the role builder on a draft that was never out; an archived draft's rows open its board, and its roles stay editable from Project settings → Roles); Add role → role builder; steps → their screens; Project settings → `/projects/[id]/settings`.
