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

**Producer** (`ProducerPane`, the Account tab, UI/UX step 4b):
- Page header (`ScreenHeader`): large title "Account" and a round Settings button. The loading and error states keep the same header.
- The company: logo (or initials), name with the verified check, "type · place · since year".
- The verification row (`ProducerVerificationRow`) → `/verify-producer`.
- **Your account** section: Company profile (logo, name, type and website) → `/producer-profile-edit`; View as talent → `/profiles/producer/[id]`; Saved talent → `/saved-talent`; Settings → `/settings`.
- What talent see (`ProducerTrustCard`), then the private facts (website, contact person; left out when empty; country, portfolio links and the read-only phone join here once the profile carries them), the work so far as facts (`ProducerLifetimeTiles`, no hero metrics) and the plan preview (`ProducerPlanCard`).
- Sign out lives in Settings.

## States
- Loading: centered spinner · Error (first load only): "Something went wrong" + "Try again"
- 401 from profile fetch → clears session and `router.replace('/role-splash')`
- Stale-while-revalidate: after first success, fetch failures silently keep rendered data
- Pull-to-refresh in both panes; refetch on every focus (so edits appear on return)

## Actions & navigation out
- Talent fetch: `getOwnTalentProfile()`; producer fetch: `getOwnProducerProfile()` + `listOwnVerifications()` in parallel (verifications failure swallowed to `[]`)
- Talent also loads its ON-SET credits quietly from `getTalentPublicProfile(id)`
- "Edit profile" → `/profile-edit` (talent); Company profile → `/producer-profile-edit` (producer); "Complete your profile" → `/profile-complete`
- Section empty states and readiness hints → `PROFILE_EDIT_TARGET_ROUTES[target]` (`src/lib/profile-edit-routes.ts`, tested; re-exported by `src/screens/talent-profile/profile-routes.ts`). Every target has an editor: the gallery for the showreel, digitals and natural photos; `/profile-edit` for credits and height; `/profile-complete` for look changes and sizes; its own sheet for work types, the intro video, playing age, training, brands, not open to and chest/waist/hips ([profile-work-types](profile-work-types.md), [profile-field-editors](profile-field-editors.md))
- Manage rows: Languages → `/profile-edit`; Look and Availability & travel → `/profile-complete`; Work types → `/profile-work-types`
- Availability pill → `updateTalentProfile({ availabilityStatus, busyUntil? })`, optimistic and one request at a time; on failure the status goes back to the last one the server confirmed, with the toast "profile.availability.saveFailed"
- The producer's verification row → `/verify-producer`

## Notes
- Arrow glyphs are RTL-aware (`forwardArrow`: '→' EN, '←' AR); language toggle logic exists but its UI is commented out pending a Settings screen.
