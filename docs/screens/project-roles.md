# Project roles (wizard step 3)

**Route:** `/projects/[id]/roles` · **File:** `app/projects/[id]/roles.tsx`
**Who sees it:** The owning producer, normally with a DRAFT project.

## Purpose
List/add/edit/delete the project's roles, then continue to Review & submit.

## Entry points
- "Save & continue" from `/projects/[id]/logistics`; "Manage roles" checklist row / empty-state CTA on `/projects/[id]`.

## UI structure
- Navigation bar (`ProjectPage`, UI/UX step 4a): system Back (`safeBack` → `/(tabs)/projects`) and "Roles"; the step bar (`WizardSteps`) only on a draft.
- Title "Who are you casting?" + subtitle.
- When roles exist: eyebrow "ROLES ({{count}})" + inline "+ Add role" accent link (editable drafts only).
- Role rows (Surface): title + **PayPill** (dot-colored pill: "Paid pill w/ amount" gold, deferred amber, unpaid neutral), meta line (category · gender · age range · headcount), 2-line description. Tap → edit in role-builder; long-press (350ms) → delete confirm (editable drafts only).
- Empty state: "No roles yet" / "The first role makes your project ready to publish." + primary "Add the first role".
- Footer (editable drafts only): full-width primary "Review & submit".
- Owns the **delete confirmation Modal**: `Delete the role "{{name}}"?` / "You can't undo this." with Cancel / Delete (destructive, loading state); backdrop tap dismisses unless deleting.

## States
- Loading spinner; error (first load only) + Back. Focus refetch keeps last good data.
- Editability gate: `isDraft = status === 'DRAFT' && !rolesFrozen` — non-draft/frozen projects render read-only (no add/edit/delete/review CTAs).

## Actions & navigation out
- Load: `GET /projects/:id` on focus.
- Add → `/projects/[id]/role-builder`; edit → same route + `roleId` param.
- Delete: `DELETE /roles/:id` (`deleteRole`) then refetch; errors toast.
- "Review & submit": guards zero roles with toast "Add at least one role before reviewing." (pre-empting the backend's ProjectRequiresRole error), else pushes `/projects/[id]/review`.

## Notes
- Delete is long-press-only — there is no visible delete affordance on the row.
- Modal uses sibling backdrop + card (not nested stopPropagation) for reliable Android dismissal, per in-file comment.
