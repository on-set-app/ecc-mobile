# Project invitations (producer)

**Route:** `/project-invites` · **File:** `app/project-invites.tsx` → `src/screens/project-team/ProjectInvitesScreen.tsx`
**Who sees it:** a producer invited onto another producer's project (contract B6). Producer only.

## Entry points
- The `PROJECT_TEAM_INVITE` notice (`actionRoute: /project-invites`).
- Projects tab: a row "N project invitations" above the list while any are pending.

## UI structure
- `ScreenHeader`: Back (to Projects), "Project invitations".
- One card per invitation (`Surface`, no glass): the inviting company's logo, the project title, "{company} invited you as {role}", what that role can do and when the invitation runs out, then Accept (tinted) and Decline (ghost).
- Empty: "No invitations right now". Unverified sign-in email (`emailVerified: false`): how to verify it, since invitations go to that address.

## Actions
- Accept → `POST /project-invites/:id/accept`, toast, replace with `/projects/[id]`. `PROJECT_MEMBER_EXISTS` (joined elsewhere) says "You're already on this project." and opens it too. The invitation is left as the server has it, so it can show here again until the server stops listing it.
- Decline → asked first → `POST /project-invites/:id/decline`.
- A refused answer (expired, already answered, no producer profile) is toasted and the list read again.
