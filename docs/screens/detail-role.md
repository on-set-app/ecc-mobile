# Role details (talent)

**Routes:** `/roles/[id]`, `/roles/[id]/apply`, `/roles/[id]/applied` · **Files:** `app/roles/[id].tsx`, `app/roles/[id]/apply.tsx`, `app/roles/[id]/applied.tsx`
**Who sees it:** Signed-in talent (the "should I apply?" surface, then the apply flow).

## Purpose
Shows one open role with its project so a talent can decide whether to apply, then takes the application.

## Entry points
- Role tiles: Today's "Roles for you", the Roles tab, Saved roles.
- Invitation "View role", the project page, notification actionRoutes that point at `/roles/:id`.
- Deep links; the route still accepts a legacy `projectId` param and ignores it (the discovery endpoint embeds the project).

## UI structure — Role details
- **Navigation bar** (`NativeHeader`): system Back (`safeBack` to `/(tabs)/explore`) and "Role details".
- **Cover** (`Hero`) when the project has one.
- **Lead card** (`Surface`): the talent type as an accent `Tag`, the role (title1), the project name as a link to `/roles/project/[id]` (`from=role`), "project type · city", then the match line ("Strong match" / "Good match") and "Apply by <date>" (`roleMatchNote`). Ended or closed roles say why here.
- Withdraw application: a danger row while the application is SUBMITTED / SHORTLISTED and the list passed `applicationId`.
- **Casting brief**: the description, then fact rows: Where, Shoot dates ("12–14 Jan · 3 days", `shootFactLine`), Pay, Application deadline.
- **Who they want** (`RoleRequirements`: looking for, height & weight, how many, the schedule check when the server sent one).
- **What to submit**: "Your profile, a recent headshot and a short introduction."
- **Project owner** (`ProducerTrustRow`; opens the producer profile).
- Footnotes: compensation is indicative, the paid-on-time disclaimer (when a percentage shows), and "Free to apply…" or the address note.
- Save is the bar's bookmark item (toggle, optimistic). The one amber primary "Apply for this role" is a button at the end of the page. Applied → inert "You applied · <status>"; shoot over or deadline passed → a disabled label (`roleDetailActions`).

## UI structure — Apply to role
- The native bar: "Apply to role" and the system Back to the role.
- The role and project, once; the calendar clash (`ConflictNotice`, a warning, never a block).
- "Your application": "Optional message" (500 characters, counter), the hint that the producer sees it with the headshot.
- "Your contact details stay private until you choose to share them."
- The two stored ticks (`ConsentTicks`: "I am available for the stated shoot dates.", "I agree to share my public profile with this project owner.").
- Submit application (primary, loading while sending), which waits for both ticks.
- A role already applied to, or past its shoot or deadline, shows a line saying so and Back instead of the form.

## UI structure — Application sent
- Replaces the apply screen: the "next scene" art, "Application sent", a line pointing to My applications, then "View applications" (replaces to `/my-applications`) and Done (back to the role, which re-reads it and shows it applied). No swipe back.

## States
- Role: spinner under the header; error (never loaded) "Role unavailable" + message + Back. Focus re-reads keep the last good data.
- Apply: spinner while the role loads; an error line + Back.

## Actions & navigation out
- Load: `GET /discover/roles/:id` (`getOpenRole`) on every focus; then the producer's public profile and the talent's own profile (best-effort).
- Apply: the fit check (gender / age / height / weight) asks first when the brief does not match, then pushes `/roles/[id]/apply` (once per visit: a double tap does not stack two). `intent=apply` (from the project page) starts this once per visit.
- Submit: `POST /roles/:id/applications` (`applyToRole`, with `consents` APPLY_AVAILABLE_FOR_DATES and APPLY_SHARE_PROFILE at their current version) → `/roles/[id]/applied`. A note whose contact details were hidden shows an info toast. `PRODUCER_BLOCKED` → error toast with a "Blocked accounts" action; `NOT_ALLOWED` → error toast; `ROLE_NOT_OPEN` → error toast and back to the role, which re-reads.
- Withdraw: confirm sheet → `withdrawApplication` → back to the applications list.

## Guardian-managed minors (B7)
- On the apply screen (`/roles/[id]/apply`), a submit refused with `APPLICATION_NOT_ALLOWED` says who the role is for when the server gives the reason (`ROLE_FOR_MINORS`: only guardian-managed minors, through their guardian; `ROLE_FOR_ADULTS`: adults 18+); any other reason keeps the old line. `TALENT_MINOR_CONSENT_REQUIRED` says the guardian's consent is needed first.
