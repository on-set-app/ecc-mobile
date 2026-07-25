# Project detail (producer)

**Route:** `/projects/[id]` · **File:** `app/projects/[id]/index.tsx`
**Who sees it:** The owning producer (fetches via producer-scoped `GET /projects/:id`).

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
