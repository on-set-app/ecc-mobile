# Role Select / Confirm

**Route:** `/role` · **File:** `app/role.tsx`
**Who sees it:** Signed-in users whose account has `roleConfirmed === false`

## Purpose
Commit the user's role (Talent or Producer) to the backend. Doubles as a confirm screen when a prelaunch role was picked on the splash but the auto-confirm during OTP verify failed.

## Entry points
- Redirect from `app/index.tsx` when the session's `pair.user.roleConfirmed` is false (e.g. auto `setRole` in `/auth/verify` failed, or user signed in via "I already have an account" with no prelaunch role).

## UI structure
- Header: "How will you use the app?" + "You can change this later." — or, if pre-selected from splash: "Is this right?" + "We pre-filled your choice."
- Two selectable glass cards: "I'm a talent" (circle visual) and "I'm a producer" (grid visual); selected card gets accent border/glow.
- Bottom: "Continue" primary button (disabled until a card is selected, spinner while submitting).

## States
- On mount, reads saved prelaunch role and pre-selects it (switches copy to confirm mode).
- Submitting: button shows loading. Error: toast with server message or "Couldn't set your role. Try again."

## Actions & navigation out
- "Continue" → `POST /auth/role` (`setRole`) → `markRoleConfirmed(role)` locally → `router.replace('/')` so `app/index.tsx` decides between onboarding wizard (no profile) and `(tabs)` (profile exists).

## Notes
- Deliberately routes to `/` rather than hard-coding a wizard route — returning users with an existing profile would otherwise be forced through onboarding again (and 409 on submit).
- `markRoleConfirmed` is critical: the JWT is not reissued after setRole, so local session state must be patched or the user bounces back to `/role`.
