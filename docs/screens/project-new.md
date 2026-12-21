# New project (wizard step 1) and Edit project

**Route:** `/projects/new` (`?id=` edits a saved project) · **File:** `app/projects/new.tsx`
**Who sees it:** Signed-in producer.

## Purpose
Step 1 of the producer wizard (UI/UX step 4a, prototype "projectCreate"): title, type and project brief; saves a DRAFT. With `?id=` it is the edit form for those fields.

## Entry points
- "+" and New project on the Projects tab; Edit project in Project settings; the Project step on a draft's page; Edit details on Review.

## UI structure
- Page header (`ProjectPage`): Cancel and "New project" (step 1 of the flow, DESIGN.md Modal grammar), or round Back and "Edit project".
- New: the step bar (`WizardSteps`), then the page art (script) above "Tell us about your project". Edit: the art above one line saying the rest of the call stays as it is.
- Project title, Project type (`ProjectTypePicker`, the admin-managed list), Project brief (max 5000).
- Bottom bar: the form message, primary "Next: dates and location" (new) or "Save changes" (edit), and on a new project "Save as draft" under it. The button pressed shows the spinner; the other waits, disabled.

## Actions & navigation out
- New: `POST /projects`, then Dates & location (`router.replace`), or with Save as draft a toast and the project page.
- Edit: `PATCH /projects/:id`; a live call whose reviewed fields change asks first and says it went back to review. Back to wherever the edit came from.
- Errors go under their field (type refusals re-read the type list); a not-editable refusal is the form message.

## Notes
- Cancel on a new project with something typed asks "Discard this project?" (`useWizardLeaveGuard`).
