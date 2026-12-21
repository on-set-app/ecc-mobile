# Project detail (producer)

**Route:** `/projects/[id]` · **File:** `app/projects/[id]/index.tsx` (dispatcher)
**Who sees it:** The owning producer (fetches via producer-scoped `GET /projects/:id`).

> **Since simplification step 4** `/projects/[id]` fetches the project once and dispatches. A PUBLISHED or CLOSED project with roles opens on its **applicants board** (`src/screens/projects/board/ProjectBoard.tsx`): Back "Projects", a role pull-down, the facts line, a "…" menu, and New · Shortlist · Offers · Booked with counts and a hint line. New rows swipe to shortlist (toward the end edge) or Not this time (toward the start), optimistically, with accessibility actions. Offers and Booked rows open `/bookings/[id]`; "…" also holds Not this time, Cancelled and declined, sort, Select, schedule, client links, edits, Project details and wrap up. Every other project opens on the overview described below (`src/screens/projects/ProjectOverview.tsx`), which is also `/projects/[id]/details`.

> **Project team (B6).** The board's "…" adds Project team and the overview a Project team row (`/projects/[id]/team`), both only when the server sends `myPermission` (older servers have no teams). A member sees only what their `myPermission` allows (`src/lib/project-team.ts`, `projectAllows`): edits, roles and Reopen applications need Editor, close and delete need the owner, client links need Editor. Row triage (swipe, long press) shortlists for a Reviewer too (their drag toward Not this time rubber-bands to a fifth of the row, `swipeTravel`, and springs back); Not this time there, and in Select mode's toolbar, needs decide (Editor), so a Reviewer's Select mode offers Compare alone. The New and Shortlist hints show only to whoever may act on them.

## Purpose
Read view + DRAFT re-entry hub for one project: status banners, draft completion checklist with jump-links into wizard steps, roles list, description.

## Entry points
- Projects tab rows; `router.replace` from `/projects/[id]/review` after submit; notifications.

## UI structure
- Nav row: back ("Back", `safeBack` → `/(tabs)/projects`).
- Hero: title (display) + chip row: `ProjectStatusBadge` (md), type Tag, 📍 location Tag, 📅 date-range Tag (RTL-aware arrow separator).
- Status banners (mutually exclusive by status):
  - REJECTED → "Action needed" card + moderator's `rejectionReason` + primary "Try again" → `/projects/[id]/logistics` (re-editing auto-bumps to DRAFT server-side).
  - PENDING_REVIEW → "In review" / "Your project is being reviewed. We usually respond within 24 hours."
  - PUBLISHED → "Casting is live" copy + primary "Applications" → `/projects/[id]/applications`.
  - DRAFT → "Draft — keep going" checklist card: "{{completed}}/{{total}} done"; rows (✓/◌) for Project (informational, disabled), "Edit shoot dates" → `/projects/[id]/logistics`, "Manage roles" → `/projects/[id]/roles`; "Submit for review" button appears only when all 3 steps are done → `/projects/[id]/review`.
- "Roles ({{count}})" section: empty state ("No roles yet" + hint + "Manage roles" button when DRAFT) or role cards (title, pay Tag — EGP currency for PAID — meta line: category · headcount · age range · gender).
- "Description" section (demoted below roles).

## States
- Loading spinner; error (first load only): "Something went wrong"-style block + Back. Focus-refresh errors after first success are swallowed.

## Actions & navigation out
- Load: `GET /projects/:id` on focus.
- All CTAs are pure navigation (logistics / roles / review / applications) — no mutations on this screen.

## Notes
- Draft completion = identity (always true) + logistics (both shoot dates set) + roles (≥1). Submit gating is client-side pre-emption; server still enforces.
- Dates render from the raw `YYYY-MM-DD` slice at UTC to avoid timezone drift (documented in-file).
- Identity checklist row is intentionally disabled — identity re-edit was deferred.
