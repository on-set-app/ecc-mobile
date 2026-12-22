# Profile tab

**Route:** `/me` (`/(tabs)` redirects here) · **File:** `app/(tabs)/me.tsx`
**Who sees it:** all signed-in users — renders a completely different pane per role

## Purpose
The user's own profile. Talent gets `TalentProfileView` in owner mode (see `profile-talent-public.md`); producer gets a classic framed pane with verification status.

## Entry points
- "Profile" tab (both tab bars). If session is not `signed-in`, renders a bare `GlassBackdrop` (blank).

## UI structure
**Talent** (`TalentPane` → `TalentProfileView mode="owner"`, full layout in `profile-talent-public.md`):
- "My profile" title with a round Settings button, the hero pager with "Edit photos", identity with the availability pill (tap to change), stats
- "Edit profile" (amber primary) · "Preview profile" (outline, opens `/profiles/talent/[id]?preview=1`)
- One "Complete your profile" card (percentage + next step, to `/profile-complete`)
- Tabs; each work-type tab starts with its readiness card; Overview ends with the owner slot (account rows)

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
- Talent also loads its ON-SET credits quietly from `getTalentPublicProfile(id)`
- "Edit profile" → `/profile-edit` (talent) or `/producer-profile-edit` (producer); "Complete your profile" → `/profile-complete`
- Section empty states and readiness hints → `PROFILE_EDIT_TARGET_ROUTES[target]` (`src/lib/profile-edit-routes.ts`, tested; re-exported by `src/screens/talent-profile/profile-routes.ts`). Every target has an editor: the gallery for the showreel, digitals and natural photos; `/profile-edit` for credits and height; `/profile-complete` for look changes and sizes; its own sheet for work types, the intro video, playing age, training, brands, not open to and chest/waist/hips ([profile-work-types](profile-work-types.md), [profile-field-editors](profile-field-editors.md))
- Manage rows: Languages → `/profile-edit`; Look and Availability & travel → `/profile-complete`; Work types → `/profile-work-types`
- Availability pill → `updateTalentProfile({ availabilityStatus, busyUntil? })`, optimistic and one request at a time; on failure the status goes back to the last one the server confirmed, with the toast "profile.availability.saveFailed"
- `VerificationCard` tap (unverified/rejected) → `/verify-producer`
- "Sign out" → `clearSession()` + `router.replace('/role-splash')`

## Notes
- Arrow glyphs are RTL-aware (`forwardArrow`: '→' EN, '←' AR); language toggle logic exists but its UI is commented out pending a Settings screen.
- Producer pending-verification copy also appears under Status details ("Your first project will be reviewed by our team...").

## Guardian-managed minors (B7)
- While the guardian switch is on, a guardian-managed child's own profile (the guardian's view) shows the "Guardian-managed" mark under the name and a guardian card: "Managed by {name}", a note that nobody contacts the child directly, and the consent status (Pending, Approved, Rejected, Expired) said calmly. Until consent is approved the card offers "Verify your ID" (`/verify-identity`).
