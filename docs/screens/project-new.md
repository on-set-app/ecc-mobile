# New project (wizard step 1 — Identity)

**Route:** `/projects/new` · **File:** `app/projects/new.tsx`
**Who sees it:** Signed-in producer starting a new project.

## Purpose
Step 1 of the 4-step producer wizard: captures identity (title, type, description, location), saves a DRAFT, and hands off to Logistics.

## Entry points
- "New project" CTA on the producer Projects tab.

## UI structure
- Header: "Cancel" (abandons the wizard; `safeBack` → `/(tabs)/projects`) + "Step 1 of {{total}}" caption + `ProgressBar` (1/`PROJECT_WIZARD_STEPS_TOTAL`).
- Scroll form: title "Tell us about your project" + subtitle "You can refine this anytime before submitting.".
  - "Project title" Input (max 120).
  - "Project type" Chip row (Film / TV / Commercial / Social / Event / Music video / Web).
  - "Description" multiline Input (max 5000).
  - "Governorate" Chip row — 4 popular (Cairo, Giza, Alexandria, Qalyubia) + "Show all" chip expanding to all `EgyptGovernorates`.
  - "City" Chip row (major cities for the picked governorate; picking a governorate resets city).
- Footer: full-width primary "Save draft & continue".

## States
- No load state (pure create form). Submitting spinner on the CTA.
- Validation: all issues collected at once and shown as a toast stack — missing type ("Pick a project type."), missing governorate/city ("Pick a governorate and city."), plus Zod issues from `CreateProjectInput` via `formatZodIssues`.

## Actions & navigation out
- Submit: `POST /projects` (`createProject`) → `router.replace('/projects/[id]/logistics')` with the created id. The detail screen is no longer the wizard exit; it's the read view / DRAFT re-entry hub.
- Failure: server-error toast or generic "Couldn't save the draft. Try again."

## Notes
- Header action is deliberately "Cancel", not "Back" (abandons an unsaved wizard).
- This screen always creates — re-entry/editing identity is handled elsewhere (per comments, a dedicated edit-identity flow was deferred).
