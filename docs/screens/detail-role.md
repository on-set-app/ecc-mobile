# Role detail (talent)

**Route:** `/roles/[id]` · **File:** `app/roles/[id].tsx`
**Who sees it:** Signed-in talent (the screen is the talent-side "should I apply?" surface).

## Purpose
Shows a single open role with its parent project context so a talent can decide whether to apply. Owns the Apply sheet (optional cover note).

## Entry points
- Explore/discovery role cards.
- Deep links; the route still accepts a legacy `projectId` param for old links but ignores it (the discovery endpoint embeds the project).
- Invitation "View role" flows and notification actionRoutes that point at `/roles/:id`.

## UI structure
Layout from the RoleDetail board (UI pass). The navigation bar is hidden; the edge swipe still goes back, and Android hardware back with no history takes the same fallback as the round Back. A solid strip sits behind the status bar (`StatusBarBackdrop`), and the round buttons come first in screen-reader order.
- **Round Back** (`DetailTopBar`, chrome kit `RoundButton`, mirrored in RTL) floats top-leading over the scroll view; it falls back to `/(tabs)/explore` via `safeBack`. No share or "…": the screen has no share link or overflow action.
- **Lead card** (solid `SectionCard`): project type tag, role title (title1), the project name as a link to the talent project page (`/roles/project/[id]`, `from=role`), the producer row (`ProducerTrustRow`: logo or initials, name, green check when verified, rating / "N% paid on time" from the producer's public profile, else "Verified by ON-SET" / "Not verified yet"; opens the producer profile), then the facts row: **Pay** (amount or pay status), **Shoot dates** (a contiguous run as its span, separate days with gaps listed one by one, caption "N days"; `shootFact` in `src/lib/detail-layout.ts`; the cells stack at accessibility text sizes), **Where** (city/governorate label; no address before a booking).
- **Match card** (only when there is something to say, `roleMatchNote`): "Strong match" (accent) / "Good match" while the talent can apply, and "Apply by <date>" while the deadline is ahead.
- Ended / closed: a card with the reason ("The dates on this role have passed…", "The apply-by date for this role has passed.").
- Withdraw: a danger row in the page while the application is SUBMITTED / SHORTLISTED and the applications list passed `applicationId`.
- **About the role** (description in a card) and **Who they want** (`RoleRequirements`: looking for, height & weight, casting count, schedule when the server sent one).
- Footnotes: the paid-on-time disclaimer (when a percentage shows) and "Free to apply. The street address…" (open) or the address note.
- **FloatingActionBar**: Save (bookmark toggle, `selected`, optimistic `saveRole` / `unsaveRole`) and the one amber primary "Apply for this role" (hint "Free to apply"). Applied → inert "You applied · <status>" (`done`); shoot over → disabled "This shoot has already happened"; deadline passed → disabled "Applications have closed" (`roleDetailActions`). Scroll content is padded with `useFloatingActionBarInset()` and `useDetailTopInset()`.
- Owns **ApplySheet**: bottom modal with Cancel / title, the role context, the schedule conflict notice, the optional note (500 chars, counter) and the send button.

## States
- Loading: centered spinner under the round Back.
- Error (only if never loaded): "Role unavailable" + message + Back button. Since the discovery endpoint filters to PUBLISHED + open, a 404 means closed/withdrawn.
- Once loaded, focus-refresh errors are swallowed (`hasLoadedRef`) — the last good data stays.

## Actions & navigation out
- Load: `GET /discover/roles/:id` (`getOpenRole`) on every focus; then the producer's public profile and the talent's own profile (best-effort).
- Apply: the fit check (gender / age / height / weight) asks first when the role's brief does not match; then the ApplySheet. `intent=apply` (from the project page) starts this once per visit.
- Submit apply: `POST /roles/:id/applications` (`applyToRole`) → toast → `router.replace('/my-applications')`. `PRODUCER_BLOCKED` → error toast with a "Blocked accounts" action; `ROLE_NOT_OPEN` closes the sheet and re-reads.
- Withdraw: confirm sheet → `withdrawApplication` → back to the applications list.
- Back → `safeBack` to `/(tabs)/explore`.

## Guardian-managed minors (B7)
- Apply refused with `APPLICATION_NOT_ALLOWED` says who the role is for when the server gives the reason (`ROLE_FOR_MINORS`: only guardian-managed minors, through their guardian; `ROLE_FOR_ADULTS`: adults 18+); any other reason keeps the old line. `TALENT_MINOR_CONSENT_REQUIRED` says the guardian's consent is needed first.
