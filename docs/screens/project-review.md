# Review project (wizard step 4)

**Route:** `/projects/[id]/review` · **File:** `app/projects/[id]/review.tsx`
**Who sees it:** The owning producer with a DRAFT, and team members who may edit it (UX phase B6).

## Purpose
Read-only confirmation of the whole project, then Submit for review (UI/UX step 4a).

## Entry points
- Continue on `/projects/[id]/roles`; the committing button on a complete draft's page.

## UI structure
- Navigation bar: system Back, "Review project"; the step bar.
- The project as one card: type tile, title, type, brief.
- **Dates & location** section: shoot dates, location, application deadline (a missing or invalid one is a danger row leading back to Dates & location), private address; blockers in words under it.
- **Roles** section, or the missing-role line.
- **Before publishing**: the go-live note (verification), or the legacy verify banner.
- Bottom bar: the form message; the stored tick ("I confirm this is a legitimate casting call and all details are accurate.", `ConsentTicks`, contract B5); primary "Submit for review", disabled while submitting and until the tick is ticked; and "Edit details" → `/projects/new?id=`.
- Project team (B6): Submit and its tick show only with `PROJECT_SUBMIT`; on an archived draft only the owner gets them, and an editor reads "Only the project's owner can publish it again." in their place. Anyone else without `PROJECT_SUBMIT` reads that their role doesn't include submitting. "Edit details" needs `PROJECT_EDIT`. A project without `myPermission` (an older server) is the caller's own.

## Actions & navigation out
- `POST /projects/:id/submit` (`submitProject`, JSON body `{ consents: [PROJECT_LEGITIMATE_CASTING] }`) → `/projects/[id]/submitted`. Blockers scroll to their section (animated only when motion is allowed) and are announced.

## Notes
- A refused tick (`CONSENT_KIND_NOT_ALLOWED` / `CONSENT_VERSION_UNKNOWN`) is said in the form message above Submit and announced: "…isn't accepted… Update the app and try again."
- `409 PROJECT_INVALID_TRANSITION` re-reads the project: gone from Drafts, the form message says it was already submitted; still a draft (the owner archived it while an editor's submit was in flight), it says the project changed meanwhile and the bar shows what is left.
- `403 PROJECT_PERMISSION_DENIED` / `PROJECT_OWNER_UNAVAILABLE` say the shared calm line ("Your role on this project doesn't allow that.") in the form message, then re-read the project.
