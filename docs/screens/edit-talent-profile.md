# Edit Talent Profile

**Route:** `/profile-edit` (pushed page) · **File:** `app/profile-edit.tsx`
**Who sees it:** Signed-in TALENT users with an existing profile

## Purpose
Full editor for the talent profile: headshot, identity, bio, skills, dialects, social links and work from outside the app, saved as one PATCH (headshot and external work excepted: they write through their own endpoints right away). Photos, videos and the voice sample are on their own page, **Manage media** (`/profile-media`); skills are picked on their own page, **Skills** (`/profile-skills`), and saved with this form. Work types moved to their own screen, [profile-work-types](profile-work-types.md); the profile-phase fields (playing age, training, brands, not open to, chest/waist/hips, intro video) have their own pages, [profile-field-editors](profile-field-editors.md).

## Entry points
- "Edit profile" on the talent's Profile tab, the Languages manage row, and the "Edit" / "Add" of the sections it holds (`PROFILE_EDIT_TARGET_ROUTES`: credits, height).
- `?section=gallery` (old links) redirects to Manage media, which `PROFILE_GALLERY_ROUTE` now names.

## UI structure
- `SettingsPage`: round Back (asks before discarding edits) and the title "Edit profile". Save sits after the section list (the screen's one amber fill), with its one problem message under it.
- Headshot `AvatarPicker` (tap to pick and upload) with its caption.
- Collapsible `EditSection`s (title + one-line summary):
  - **Manage media** row (photos and videos count) → `/profile-media`, below.
  - **Identity**: display name, height, weight, gender (UX phase B3a: Female, Male, Non-binary, Prefer not to say; Non-binary only where the server stores `genderIdentity`; the body carries `gender` MALE/FEMALE/OTHER and, on such a server, `genderIdentity`; an old OTHER reads Prefer not to say), governorate, languages, "Open to travel for shoots".
  - **Bio**: multiline with a counter.
  - **Skills** row (the count, a chevron) → `/profile-skills`, below.
  - **Dialects** (`DialectChecklist`). Summary "Chosen: n".
  - **Social links** (`SocialLinksEditor`, per-platform handle or URL).
  - **Work from outside the app** (`ExternalCreditsEditor`).

## States
- Loading: centered spinner. Load error: message + Back. 401 on load → sign out to Welcome.
- Save stays tappable (disabled only while saving); problems show under their fields and the first one is scrolled to and announced.
- Save success: toast "Profile saved.", or the redaction notice when the server hid contact details in the name or bio.

## Actions & navigation out
- Mount → `GET /talents/me`.
- Save → `UpdateTalentProfileInput` → `PATCH /talents/me` → toast → `safeBack(router, '/(tabs)')`. 401 → sign out.
- Back → discard confirm when edited, then `safeBack`.
- Back from Manage media: the headshot and the media count are read again.

## Skills page (`/profile-skills`, `src/screens/profile-edit/SkillsPage.tsx`)
- `SettingsPage` with Back and a round check (Done). In the page's one scroll: the shared `SearchField`, "Your skills" as removable chips with "n of 40" (hidden while a query is typed), then the groups (`src/screens/skills/SkillsAccordion.tsx`) or the matches.
- The picks are Edit profile's skills draft (`src/lib/skills-draft.ts`): started when Edit profile loads, cleared when it closes. Nothing is written until Save on Edit profile, which keeps the 40 cap and the level checks; the 41st tick warns as before. Opened without Edit profile under it, it redirects there.

## Manage media (`/profile-media`, `src/screens/profile-edit/ManageMedia.tsx`)
- `SettingsPage` with Back and a round plus (add a photo or video to the portfolio). Talks to `/media` itself; slot rules in `src/lib/gallery-shots.ts`, tested.
- The large photo (`ProfileHeroPager`, 282 high) pages through every photo (`managedPhotos`: slots, digitals, natural, portfolio); a tap opens that photo's menu.
- **Photos & digitals**: a row per one-photo slot (headshot, full body, side profile, 3/4) with its thumbnail, "Cover photo", the month taken and the age when old; an empty slot row picks a photo (the capture month is asked first). Then a card each for **Digitals** (up to 4) and **Natural** (up to 6) with "n of max", a row per photo and "Add a photo" while there is room (`addToSlot: true`).
- **Video and showreel**: Introduction video → its editor; Showreel → its menu, or add a video and make it the showreel; the voice sample card.
- **Portfolio**: a row per free photo or video, "Add photo or video", then "n of 15 slots used"; the gold Done goes back.
- Menus (`galleryAssetActions`, at most five lines): Replace photo, Change shot type, Set as cover, Set as showreel, Move earlier / later (portfolio), Remove (asks first). "Set as showreel" on the intro video asks first. A full type is refused before any request with the "slot full" line; a server `MEDIA_SLOT_FULL` shows it and reloads.
- On a server without the profile phase the page keeps one digital, no Natural card, no shot type change and no intro row.

## Notes
- `categories` is no longer sent from this screen; the work types screen owns it.
- `socialLinks` is a full-array replace; invalid rows block the save.
- Sections use solid surfaces, not glass.
