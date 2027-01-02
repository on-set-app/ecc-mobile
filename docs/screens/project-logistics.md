# Project logistics (wizard step 2)

**Route:** `/projects/[id]/logistics` · **File:** `app/projects/[id]/logistics.tsx`
**Who sees it:** The owning producer (DRAFT flow; also the REJECTED "Try again" re-entry target).

## Purpose
Captures shoot dates for the project; location is shown read-only (it lives on step 1 and is locked here).

## Entry points
- `router.replace` from `/projects/new` after creating the draft; "Edit shoot dates" checklist row on `/projects/[id]`; REJECTED banner "Try again" CTA.

## UI structure
- Navigation bar (`ProjectPage`, UI/UX step 4a): system Back (`safeBack` → `/(tabs)/projects`, the leave guard asks first when it would lose a draft) and "Dates & location" (or "Edit dates & location" on a live call); then the step bar (`WizardSteps`) on a draft.
- Title "When and where is the shoot?" + subtitle "Set dates and place. You can leave them blank for now.".
- "SHOOT DATES" section: single `DateRangeField` ("Shoot dates", placeholder "Pick a date range", helper "Optional. Leave blank if not yet known."). The picker enforces format and start ≤ end and emits ISO datetimes directly.
- "LOCATION" section: read-only Surface with "City, Governorate" + caption "Location is set on the identity step. If you need to change it, discard this draft and start a new project."
- Footer: full-width primary "Save & continue".

## States
- Loading spinner; error (first load only) + Back.
- Form is seeded from the project once on first load only — a focus refetch never clobbers mid-edit state (`hasLoadedRef`).
- Submit validation: `UpdateProjectInput` Zod parse; failures → toast stack via `formatZodIssues`.

## Actions & navigation out
- Load: `GET /projects/:id` on focus.
- Submit: `PATCH /projects/:id` (`updateProject` with `shootStart`/`shootEnd`, nullable) → `router.push('/projects/[id]/roles')`.
- Failure: server-error toast (e.g. 409 PROJECT_NOT_EDITABLE surfaces as its server message) or "Couldn't save the schedule. Try again."

## Notes
- Dates are optional at this step; completeness is enforced only at the detail checklist / submit stage.
- The "Change location" affordance was deliberately cut — routing back to `/projects/new` would orphan a second DRAFT.
