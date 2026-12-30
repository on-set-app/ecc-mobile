# Edit Talent Profile

**Route:** `/profile-edit` (pushed page) · **Files:** `app/profile-edit.tsx`, `src/screens/profile-edit/pages/*`
**Who sees it:** Signed-in TALENT users with an existing profile

## Purpose
One list for the whole talent profile: the photo, what is still missing, and seven rows, each opening its own page with its own Save. Nothing on the list itself is saved. Complete your profile (`/profile-complete`) was folded in: its route redirects here (`src/lib/retired-profile-routes.ts`).

## Entry points
- "Edit profile" beside "Producer preview" on My profile, and its "Manage profile →" card; Settings › Profile / account keeps a link.
- The profile reminders (`MISSING_ITEM_ROUTES`) open the page itself; `?section=` on this route opens the list with that page pushed over it (`PROFILE_EDIT_SECTION_ROUTES`: the page keys, and the older `skills`, `identity`, `gallery`).

## UI structure
- `SettingsPage`: system Back and the title "Edit profile".
- The photo (`AvatarPicker`, saved as it uploads) with "Change photo".
- The missing card (hidden when nothing is missing): "N things left", the percentage and bar, one row per missing item (`missingCardItems`, `src/lib/profile-edit-pages.ts`), each opening the page that adds it.
- Seven rows (`PROFILE_EDIT_PAGES`), each with its icon and what is filled in:
  1. **Photos & video** → Manage media (`/profile-media`, below).
  2. **Basics** (`/profile-basics`): name, gender, governorate; Playing age opens its editor.
  3. **About & links** (`/profile-about`): bio, social links (every platform).
  4. **Skills & languages** (`/profile-skills-languages`): Skills (the Skills page, below), languages, dialects. `?open=skills` opens the Skills page over it.
  5. **Look & sizes** (`/profile-look`): height, weight, build, clothing and shoe size, skin, hair, eyes, glasses, tattoo and place, braces, scars, look changes; Measurements and Nationality & look open their editors; a note opens Manage media to update the photos.
  6. **Work & experience** (`/profile-work`): Work types, Experience & preferences, Training, Brands, Not open to open their editors; external work in place; union membership (actors) and fears.
  7. **Availability & travel** (`/profile-availability`): status, available from, travel, valid passport; Work preferences opens its editor.

## Every field's home
`PROFILE_FIELD_HOMES` (`src/lib/profile-edit-pages.ts`) names one for every key of the profile update, tested. Blood type, marital status, education and allergies are no longer asked (producers never see them): no page sends them, so a stored answer stays. Not edited here, as before: date of birth, stage name, city, the `skills` mirror. `openToTravel` is derived by the server from "How far you travel".

## The pages (`src/screens/profile-edit/useProfilePage.tsx`)
- Save sends only the fields changed on that page (`profileEditPatch` with the page's fields, `src/lib/profile-edit-form.ts`); nothing changed just goes back. A cleared height, weight, shoe size, bio, tattoo place or scars is sent as null and erased.
- Back, the edge swipe and Android's back ask "Discard your changes?" when the page has unsaved edits (`useDiscardGuard`); the older editors use it too (`ProfileFieldEditor`).
- Back on a page the profile is read again; every field not touched there takes the fresh value.
- Save success: toast "Profile saved.", or the redaction notice when the server hid contact details in the name or bio; then back to the list.

## Skills page (`/profile-skills`, `src/screens/profile-edit/SkillsPage.tsx`)
- `SettingsPage` with Back and a check bar item (Done). In the page's one scroll: the shared `SearchField`, "Your skills" as removable chips with "n of 40" (hidden while a query is typed), then the groups (`src/screens/skills/SkillsAccordion.tsx`) or the matches.
- The picks are the skills draft of Skills & languages (`src/lib/skills-draft.ts`): started when that page loads, cleared when it closes. Nothing is written until its Save, which keeps the 40 cap and the level checks; the 41st tick warns as before. Opened without Skills & languages under it, it opens Skills & languages with the Skills page over it.

## Manage media (`/profile-media`, `src/screens/profile-edit/ManageMedia.tsx`)
- `SettingsPage` with Back and a round plus (add a photo or video to the portfolio). Talks to `/media` itself; slot rules in `src/lib/gallery-shots.ts`, tested.
- The large photo (`ProfileHeroPager`, 282 high) pages through every photo (`managedPhotos`: slots, digitals, natural, portfolio); a tap opens that photo's menu.
- **Photos & digitals**: a row per one-photo slot (headshot, full body, side profile, 3/4) with its thumbnail, "Cover photo", the month taken and the age when old; an empty slot row picks a photo (the capture month is asked first). Then a card each for **Digitals** (up to 4) and **Natural** (up to 6) with "n of max", a row per photo and "Add a photo" while there is room (`addToSlot: true`).
- **Video and showreel**: Introduction video → its editor; Showreel → its menu, or add a video and make it the showreel; the voice sample card.
- **Portfolio**: a row per free photo or video, "Add photo or video", then "n of 15 slots used"; the gold Done goes back.
- Menus (`galleryAssetActions`, at most five lines): Replace photo, Change shot type, Set as cover, Set as showreel, Move earlier / later (portfolio), Remove (asks first). "Set as showreel" on the intro video asks first. A full type is refused before any request with the "slot full" line; a server `MEDIA_SLOT_FULL` shows it and reloads.
- On a server without the profile phase the page keeps one digital, no Natural card, no shot type change and no intro row.

## Notes
- `socialLinks` is a full-array replace of every platform; invalid rows block the save.
- Cards are plain surfaces, not glass.
