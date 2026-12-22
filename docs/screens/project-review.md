# Project review & submit (wizard step 4)

**Route:** `/projects/[id]/review` · **File:** `app/projects/[id]/review.tsx`
**Who sees it:** The owning producer with a complete DRAFT.

## Purpose
Read-only confirmation of the whole project (identity / logistics / roles), then a single CTA submits it to moderation.

## Entry points
- "Review & submit" footer on `/projects/[id]/roles`; "Submit for review" on the `/projects/[id]` DRAFT checklist (only when all steps complete).

## UI structure
- Header: back ("Back", `safeBack` → `/(tabs)/projects`) + "Step {{REVIEW}} of {{total}}" + ProgressBar.
- Title "Review & submit" + subtitle "Make sure everything looks right before sending to our moderators."
- **Project** section: title (h2), type caption, description.
- **Dates & location** section: key-value rows "Shoot dates" (range or "TBD") and "Location".
- **Roles ({{count}})** section: per-role summary (title, meta: category · headcount ("{{count}} people") · gender · pay, 3-line description) separated by hairlines; zero roles renders the danger caption "Add at least one role before submitting."
- CTA: full-width primary "Submit for review" (label flips to "Submitting…"), disabled while submitting and until the stored tick above it is ticked ("I confirm this is a legitimate casting call and all details are accurate.", `ConsentTicks` in the bottom bar).

## States
- Loading spinner; error (first load only) + Back; focus refetch keeps last good data.

## Actions & navigation out
- Load: `GET /projects/:id` on focus.
- Submit: `POST /projects/:id/submit` (`submitProject`, JSON body `{ consents: [PROJECT_LEGITIMATE_CASTING] }`) → `router.replace('/projects/[id]')` where the detail screen picks up PENDING_REVIEW.
- Error-code mapping to toasts: `PRODUCER_NOT_VERIFIED` → "Your producer account isn't verified yet."; `PROJECT_INVALID_TRANSITION` → "This project has already been submitted."; `PROJECT_REQUIRES_ROLE` → "Add at least one role before submitting."; else server/generic message.

## Notes
- A refused tick (`CONSENT_KIND_NOT_ALLOWED` / `CONSENT_VERSION_UNKNOWN`) is said in the form message above Submit and announced: "…isn't accepted… Update the app and try again."
- Shoot dates being unset does NOT block submit here (only ≥1 role gates the CTA), even though the detail checklist requires dates before showing its submit shortcut.
- Same UTC-safe date formatting + RTL range arrow as the detail screen.
