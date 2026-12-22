# Project team (producer)

**Route:** `/projects/[id]/team` · **File:** `app/projects/[id]/team.tsx` → `src/screens/project-team/ProjectTeamScreen.tsx`
**Who sees it:** the project's owner and its members (contract B6). Producer only.

## Purpose
Who works on the project and as what. The owner invites producers as **Editor**, **Reviewer** or **Viewer**, changes a member's role, removes members, and resends or cancels invitations. A member sees the team and can leave.

## Entry points
- The board's "…" menu → Project team; the overview's Project team row (subtitle: "Producers who work on this project with you" for the owner, "You're {role} on this project" for a member).
- The `PROJECT_TEAM_JOINED` notice (`actionRoute: /projects/<id>/team`).

## UI structure
- `ScreenHeader`: Back, "Project team"; for the owner a round "+" (opens the invite sheet) while the team has room.
- One `ListGroup` of people: the owner first, then members by join date. Each row: logo or initials, company name, a second line (the member's email in the owner's view, or "You"), the role as a neutral `Tag`. Footer for the owner: "{used} of {max} places used, invitations included."
- The owner's invitations (`ListGroup` "Invitations"): email, then "Role · Expires 4 Jan", "Role · Expired" or "Role · Declined".
- A footnote: everyone acts for the project and talent sees the owner's company (the owner with no team sees how inviting works instead).
- A member: "Leave project" (destructive button).

## Actions
- Owner taps a member → menu: Editor / Reviewer / Viewer (current one checked) and "Remove from project" (asked first) — `PATCH` / `DELETE /projects/:id/team/members/:userId`.
- Owner taps a pending or expired invitation → "Send again" (`…/resend`) or "Cancel invitation" (asked first; `DELETE …/invites/:inviteId`). A declined one has no actions.
- Invite sheet (`InviteSheet.tsx`, `FormSheet`): email, then the three roles as `OptionRow`s with what each can do; Cancel leading, Send trailing (on once the email parses and a role is picked). Refusals (already invited, already a member, team full, send caps, owner email unverified) stay in the sheet as a `FormMessage`; team full, a standing refusal or a 404 also re-read the team.
- Member: Leave (asked first; `DELETE …/members/me`), then back to Projects. A 404 (already removed) counts as left.

## Notes
- What shows follows `myPermission` and `projectPermissionAllows` (`TEAM_MANAGE`, `TEAM_LEAVE`). A refusal because the caller's standing changed (`PROJECT_PERMISSION_DENIED`, `PROJECT_OWNER_UNAVAILABLE`), an invitation already answered or a 404 is toasted and the team is read again (`teamWriteNeedsRefresh`).
- Only the latest team read lands: a request counter drops late ones, and every applied write bumps it, so a read started before the write can't undo it. A link with no id shows the load error, not a spinner; the load error is a live region on Android and announced on iOS.
- Pure logic and tests: `src/lib/project-team.ts`; client: `src/lib/project-team-client.ts`; matrix: `src/shared/constants/project-team.ts`.
