# Work types

**Route:** `/profile-work-types` (modal, slide-from-bottom) · **File:** `app/profile-work-types.tsx` → `src/screens/profile-edit/WorkTypesEditor.tsx`
**Logic:** `src/lib/work-types.ts` (pure, tested)
**Who sees it:** Signed-in TALENT users

## Purpose
Pick work types (the three tabs). Each one adds a tab that producers see (Acting, Commercial, Modeling), and each tab's checklist shows what is left to rank first for those roles. Replaces the categories chips that used to sit in the Craft section of [edit-talent-profile](edit-talent-profile.md).

## Entry points
- "Work types" row under "Manage your profile" on the Overview tab.
- The `workTypes` edit target (`PROFILE_EDIT_TARGET_ROUTES`), e.g. the "Pick the kind of modeling you do" readiness hint.

## UI structure
- `SheetHeader` from the shared field-editor frame: Cancel at the start, "Work types", Save at the end (the one amber fill).
- Intro: "Each work type adds a tab that producers see. Finish its checklist to rank first for those roles."
- One card per tab (`workTypeGroups(offeredCategories(...))`):
  - A checkbox row (role `checkbox`, 44pt+) with the tab name and, for a saved tab, its status at the end: "Ready" in the success tone, or "n of total" in the accent tone. There are only three tabs, so there is no cap to hit.
  - When checked: kind chips (Actor, Extra…; Fashion, Fitness…). A tab with a single kind picks it by itself; unchecking a tab drops its kinds.
  - The checklist for a saved tab (`workTypeChecklist`, from the server's `readiness`): each item with a Done mark (success circle with a tick) or a To do ring, read out as "<item>, Done / To do". A tab picked in this session says "Save to see this tab's checklist."; on a server without readiness nothing is shown there.
- A last card for the types without a tab yet (Content creator, Voice over): chips only, "You can pick these and they show on your profile line. Their own tabs come later."

## States
- Loading, load error and 401 come from the shared frame (`ProfileFieldEditor.tsx`).
- Errors under the card: "Pick at least one kind." (a checked tab with no kind) and "Pick at least one work type."; the first is announced.

## Actions & navigation out
- Save → `checkWorkTypes` (shared `UpdateTalentProfileInput`, values from a newer server kept as sent) → `PATCH /talents/me { categories }` → "Profile saved." → back.
- Cancel → discard confirm when edited.
