# Role builder (create / edit)

**Route:** `/projects/[id]/role-builder` (`?roleId=` for edit) · **File:** `app/projects/[id]/role-builder.tsx`
**Who sees it:** The owning producer on an editable DRAFT project.

## Purpose
Full-screen role form in two modes: create (no `roleId`) or edit (seeded from the role found inside `GET /projects/:id`).

## Entry points
- "+ Add role" / "Add the first role" and row taps on `/projects/[id]/roles`.

## UI structure
- Header sliver: "Cancel" (`safeBack` → `/(tabs)/projects`) + uppercase title "NEW ROLE" / "EDIT ROLE". No step counter (modal-style).
- Five eyebrow sections:
  1. **Basics** — "Role title" Input (max 120), "How many people?" numeric Input (1–99).
  2. **Specs** — Gender chips (+ "Any" unset chip), age min/max numeric pair, Category chips (required).
  3. **Skills & dialects** — free-text skill chip-input ("Add" button; max 20 skills, 60 chars each, tap chip to remove) + Dialect chips (max 5, others lock out).
  4. **Pay** — `Segment` for pay status (PAID/UNPAID/DEFERRED); "Amount" Input with "ج.م" prefix mounts only when PAID (amount cleared when flipping away).
  5. **Description** — multiline Input (10–5000 chars).
- Footer: full-width primary "Save role" / "Save changes".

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
