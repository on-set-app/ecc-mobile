# Review project (wizard step 4)

**Route:** `/projects/[id]/review` · **File:** `app/projects/[id]/review.tsx`
**Who sees it:** The owning producer with a DRAFT.

## Purpose
Read-only confirmation of the whole project, then Submit for review (UI/UX step 4a).

## Entry points
- Continue on `/projects/[id]/roles`; the floating dock on a complete draft's page.

## UI structure
- Page header: round Back, "Review project"; the step bar.
- The project as one card: type tile, title, type, brief.
- **Dates & location** section: shoot dates, location, application deadline (a missing or invalid one is a danger row leading back to Dates & location), private address; blockers in words under it.
- **Roles** section, or the missing-role line.
- **Before publishing**: the go-live note (verification), or the legacy verify banner.
- Bottom bar: the form message; the stored tick ("I confirm this is a legitimate casting call and all details are accurate.", `ConsentTicks`, contract B5); primary "Submit for review", disabled while submitting and until the tick is ticked; and "Edit details" → `/projects/new?id=`.

## Actions & navigation out
- `POST /projects/:id/submit` (`submitProject`, JSON body `{ consents: [PROJECT_LEGITIMATE_CASTING] }`) → `/projects/[id]/submitted`. Blockers scroll to their section (animated only when motion is allowed) and are announced.

## Notes
- `409 PROJECT_INVALID_TRANSITION` says "This project has already been submitted." in the form message.
- A refused tick (`CONSENT_KIND_NOT_ALLOWED` / `CONSENT_VERSION_UNKNOWN`) is said in the form message above Submit and announced: "…isn't accepted… Update the app and try again."
