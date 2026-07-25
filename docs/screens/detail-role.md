# Role detail (talent)

**Route:** `/roles/[id]` · **File:** `app/roles/[id].tsx`
**Who sees it:** Signed-in talent (the screen is the talent-side "should I apply?" surface).

## Purpose
Shows a single open role with its parent project context so a talent can decide whether to apply. Owns the Apply sheet (optional cover note).

## Entry points
- Explore/discovery role cards.
- Deep links; the route still accepts a legacy `projectId` param for old links but ignores it (the discovery endpoint embeds the project).
- Invitation "View role" flows and notification actionRoutes that point at `/roles/:id`.

## UI structure
- Header row: back chevron + "Back" (falls back to `/(tabs)/explore` via `safeBack`).
- Hero: project title as uppercase eyebrow, role title (display), meta caption (category · gender · age range · pay — "EGP N" for PAID, otherwise pay-status label).
- Solid Surface card with the role description.
- Sticky bottom area (absolute), three branches:
  1. Already applied (`myApplicationStatus !== null`) → "You applied" card with status Tag.
  2. Not applied → full-width primary "Apply for this role" CTA opening the ApplySheet.
  3. (Closed branch renders nothing — see Notes.)
- Owns **ApplySheet**: bottom modal (GlassSurface) with Cancel / "Apply" title, subtitle "Add a quick note (optional)…", "Note (optional)" multiline input capped at 500 chars with live counter, "Submit application" CTA (label flips to "Submitting…").

## States
- Loading: centered spinner.
- Error (only if never loaded): "Role unavailable" + message + Back button. Since the discovery endpoint filters to PUBLISHED + open, a 404 means closed/withdrawn.
- Once loaded, focus-refresh errors are swallowed (`hasLoadedRef`) — the last good data stays.

## Actions & navigation out
- Load: `GET /discover/roles/:id` (`getOpenRole`) on every focus.
- Submit apply: `POST /roles/:id/applications` (`applyToRole`, note + empty `selectedMediaIds`) → on success `router.replace('/(tabs)/applications')`.
- Error toasts: `APPLICATION_EXISTS` → "You've already applied to this role."; `APPLICATION_NOT_ALLOWED` → "This role isn't accepting applications right now."; else server/generic message.
- Back → `safeBack` to `/(tabs)/explore`.

## Notes
- `isOpen` is hardcoded `true` (documented defensive branch): any role fetched here is open by server contract, so the "closed → no CTA" branch is currently unreachable.
- Note counter uses logical alignment: `align` flips left/right by language (RTL-aware).
- Extra 72pt scroll padding so content never hides behind the sticky CTA.
