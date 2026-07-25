# Public talent profile

**Route:** `/profiles/talent/[id]` · **File:** `app/profiles/talent/[id]/index.tsx`
**Who sees it:** Any signed-in viewer; producers additionally get the invite CTA. (The talent's own tab reuses the same layout in "owner" mode from a different route.)

## Purpose
The canonical "view a talent" surface. This file owns only load/error/refresh state plus viewer affordances (share, report, invite); the layout is the shared cinematic `TalentProfileView` (`src/screens/talent-profile/`).

## Entry points
- "View profile" chips on `/applications/[id]` and role/application surfaces; explore/search results; shared deep links (`buildTalentProfileUrl`).

## UI structure
(via `TalentProfileView`, mode `viewer`, top→bottom)
- **ProfileHero**: full-bleed hero photo with identity that crossfades into a compact glass title bar (display name) on scroll; fixed floating controls stay on top — scrim-backed back chevron (start) and this screen's `topEndAction` (end): Share button (SVG share-node glyph) + Report "⋯" button.
- **CompCardStats** — height / age / languages / location / travel stat strip.
- **MediaGallery** — photo/video grid; tapping opens **MediaViewerModal** (full-screen swipeable viewer).
- **ProfileSections** — About / Craft (bio, categories, skills, dialects).
- **CreditsPanel** — verified work history (items + total, "Show all {{count}}" → `/profiles/talent/[id]/credits`).
- **SocialLinksRow** — social icon row.
- `footerSlot`: full-width primary "Invite to apply" — producers only (role check also guarantees it's not your own profile).
- Owns **ReportSheet** (`subjectType: 'TALENT_PROFILE'`) and **InviteToApplySheet** (pick one of your open roles + optional note → send invitation).

## States
- Loading spinner; error: centered message only (no back/retry button — the floating back isn't rendered in this state).
- Pull-to-refresh via the shared view's RefreshControl; focus-refresh errors after first success are swallowed.

## Actions & navigation out
- Load: `GET /public/talents/:id` (profile embeds `credits` + `creditsTotal`).
- Share: native share sheet with "Check out {{name}} on ECC: {{url}}".
- Report: ReportSheet posts a report (reasons: Spam / Harassment / Fake / Off-platform contact / Inappropriate / Minor safety / Other).
- Invite (producer): InviteToApplySheet sends the invitation; errors include "already invited" and "no open roles".
- Back: `safeBack` → `/(tabs)/explore`. Credits "Show all" → credits drilldown.

## Notes
- Share glyph is drawn inline (no design-system share icon yet).
- The same `TalentProfileView` powers the owner tab with `ownerSlot` (completeness/edit) instead of invite/report — keep changes to the shared component dual-mode-safe.
