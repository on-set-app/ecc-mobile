# Profile tab

**Route:** `/me` (`/(tabs)` redirects here) · **File:** `app/(tabs)/me.tsx`
**Who sees it:** all signed-in users — renders a completely different pane per role

## Purpose
The user's own profile. Talent gets the full-bleed cinematic `TalentProfileView` in owner mode; producer gets a classic framed pane with verification status.

## Entry points
- "Profile" tab (both tab bars). If session is not `signed-in`, renders a bare `GlassBackdrop` (blank).

## UI structure
**Talent** (`TalentPane` → `TalentProfileView mode="owner"`, hero extends under the status bar, no header chrome):
- Owner slot: `CompletenessHint` card ("{{value}}% complete" + next-step suggestion: "Add a headshot" > "Write a short bio" > "List a few skills" (needs ≥3) > "Add your height"; hidden at 100%) · "Edit profile" (primary) · "Share my profile" (secondary)
- Footer slot: "Sign out" text link

**Producer** (`ProducerPane` inside `GlassBackdrop` with a small "Profile" header; a language-toggle Pressable is commented out):
- `HeroBlock`: brass-initials avatar, company name, meta "company type · City, Governorate", inline verified dot
- `VerificationCard` (hidden when verified): unverified → "Verify your account" CTA; PENDING → "Under review — usually within 2 working days."; REJECTED → "Try again with a different reference." + rejection reason
- "Show details" / "Hide details" toggle → Website + Status detail rows
- "Edit profile" (primary) · "Sign out" link

## States
- Loading: centered spinner · Error (first load only): "Something went wrong" + "Try again"
- 401 from profile fetch → clears session and `router.replace('/role-splash')`
- Stale-while-revalidate: after first success, fetch failures silently keep rendered data
- Pull-to-refresh in both panes; refetch on every focus (so edits appear on return)

## Actions & navigation out
- Talent fetch: `getOwnTalentProfile()`; producer fetch: `getOwnProducerProfile()` + `listOwnVerifications()` in parallel (verifications failure swallowed to `[]`)
- "Edit profile" / completeness card → `/profile-edit` (talent) or `/producer-profile-edit` (producer)
- "Share my profile" → native share via `shareTalentProfile` with `buildTalentProfileUrl(id)`
- `VerificationCard` tap (unverified/rejected) → `/verify-producer`
- "Sign out" → `clearSession()` + `router.replace('/role-splash')`

## Notes
- Completeness next-step priority mirrors backend weights (photo 20 > bio 10 > skills 10 > height 5).
- Arrow glyphs are RTL-aware (`forwardArrow`: '→' EN, '←' AR); language toggle logic exists but its UI is commented out pending a Settings screen.
- Producer pending-verification copy also appears under Status details ("Your first project will be reviewed by our team...").
