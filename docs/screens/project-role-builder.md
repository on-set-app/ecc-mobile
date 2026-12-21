# Role builder (create / edit)

**Route:** `/projects/[id]/role-builder` (`?roleId=` for edit) · **File:** `app/projects/[id]/role-builder.tsx`
**Who sees it:** The owning producer on an editable DRAFT project.

## Purpose
Full-screen role form in two modes: create (no `roleId`) or edit (seeded from the role found inside `GET /projects/:id`).

## Entry points
- "+ Add role" / "Add the first role" and row taps on `/projects/[id]/roles`.

## UI structure
- A modal form sheet: Cancel leading, Add (create) or Save (edit) trailing; no step counter.
- Five titled sections (`Section`), in the prototype's "roleCreate" order (UI/UX step 4a):
  1. **Basics** — role title, talent type chips, how many people.
  2. **Who** — gender, playing age (from / to), height and weight (optional).
  3. **Skills & dialects** — required and preferred skills as rows opening the picker sheet; dialects as a grouped checklist.
  4. **Description** — the role brief.
  5. **Pay** — pay status segments; the amount in EGP only when paid.
- Errors go under their field in screen order; anything else is the form message at the top.

## States
- Edit mode: spinner while seeding; role not found in project → toast "notFound" and form stays blank.
- Field-level validation on submit (title length, category required, headcount 1–99, age 0–120 + min ≤ max, description length, PAID amount must be positive ≤ 10,000,000 — "PAID + 0 EGP" is deliberately rejected). Inline error props mark where, a toast stack lists everything at once.

## Actions & navigation out
- Create: `POST /projects/:id/roles` (`addRole`, `AddRoleInput`); Edit: `PATCH /roles/:id` (`updateRole`, `UpdateRoleInput` — explicitly sends `payAmountEgp: null` when not PAID so the server invariant can't be tripped).
- Success: `safeBack` (returns to the roles list).
- Error mapping: 409 → persistent "cross-state" toast with server detail; 400 → server Zod echo toast; 404 → role-not-found toast; else server/generic toast.

## Notes
- Form initial state is a factory (`makeInitialForm`) so the `Set`/array references are never shared across mounts.
- Numeric inputs strip non-digits inline; skills dedupe silently.
- Editing a field clears its own error immediately.
