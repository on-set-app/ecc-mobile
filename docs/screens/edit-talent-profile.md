# Edit Talent Profile

**Route:** `/profile-edit` (pushed page) · **File:** `app/profile-edit.tsx`
**Who sees it:** Signed-in TALENT users with an existing profile

## Purpose
Full editor for the talent profile: headshot, gallery, identity, bio, craft (skills and dialects), social links and work from outside the app, saved as one PATCH (gallery, headshot and external work excepted: they write through their own endpoints right away). Work types moved to their own screen, [profile-work-types](profile-work-types.md); the profile-phase fields (playing age, training, brands, not open to, chest/waist/hips, intro video) have their own pages, [profile-field-editors](profile-field-editors.md).

## Entry points
- "Edit profile" on the talent's Profile tab, the Languages manage row, and the "Edit" / "Add" of the sections it holds (`PROFILE_EDIT_TARGET_ROUTES`: credits, height).
- `{ pathname: '/profile-edit', params: { section: 'gallery' } }` (`PROFILE_GALLERY_ROUTE`) opens it with the Gallery section expanded: the showreel, digitals and natural photos targets, and the hero's "Edit photos".

## UI structure
- `SettingsPage`: round Back (asks before discarding edits) and the title "Edit profile". Save sits after the section list (the screen's one amber fill), with its one problem message under it.
- Headshot `AvatarPicker` (tap to pick and upload) with its caption.
- Collapsible `EditSection`s (title + one-line summary):
  - **Gallery** (`GalleryManager`, talks to `/media` itself; slot rules in `src/lib/gallery-shots.ts`, tested), in three zones:
    - Each item's menu comes from `galleryAssetActions` (pure, tested for both server kinds).
    1. One-photo slots (headshot, full body, profile…): an empty cell picks and uploads a photo into it; a filled cell opens a menu (Replace photo, Change shot type, Set as cover, Remove). One labelled upload runs at a time: Replace or an empty cell tapped meanwhile says "Wait for the photo that's uploading to finish." 
    2. Groups: **Digitals** up to 4 and **Natural photos** up to 6, each with an "n of max" count, its tiles and an Add tile while there is room. Uploads into a group send `addToSlot: true` so the server adds a cell instead of replacing the first digital. A tile's menu offers Change shot type, Set as cover and Remove. To replace one cell: Remove it, then Add.
    3. Portfolio photos and videos: Set as cover, Set as showreel (videos), Move earlier / later, Change shot type, Remove. The intro video carries an "Intro" badge; "Set as showreel" on it asks first ("Make your intro video the showreel?"), since it then stops being the intro.
    - "Change shot type" (only on a server with the profile phase: an older one has no relabel PATCH) opens a menu of the photo shot types, Natural included; the current one is ticked and a type with no room reads "<type> (full)" and is refused before any request. A labelled upload still running counts as taking its cell, and its type is left out of the menu (on a one-photo slot the server would otherwise supersede the moved photo when the upload registers). A server `MEDIA_SLOT_FULL` (409 from the upload URL, register or the relabel PATCH) shows the existing "slot full" copy and reloads the gallery.
    - On a server without the profile phase (`knowsProfilePhase` false) the gallery keeps one digital and offers no Natural group or shot type.
  - **Identity**: display name, height, weight, gender (UX phase B3a: Female, Male, Non-binary, Prefer not to say; Non-binary only where the server stores `genderIdentity`; the body carries `gender` MALE/FEMALE/OTHER and, on such a server, `genderIdentity`; an old OTHER reads Prefer not to say), governorate, languages, "Open to travel for shoots".
  - **Bio**: multiline with a counter.
  - **Craft**: structured skills (`SkillsAccordion`) and dialects (`DialectChecklist`). Summary "Skills: n".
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
- Gallery cover changes sync back into the headshot.

## Notes
- `categories` is no longer sent from this screen; the work types screen owns it.
- `socialLinks` is a full-array replace; invalid rows block the save.
- Sections use solid surfaces, not glass.
