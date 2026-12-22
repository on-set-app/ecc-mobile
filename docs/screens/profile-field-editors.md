# Profile field editors

**Who sees them:** Signed-in TALENT users. **Shell:** `src/screens/profile-edit/ProfileFieldEditor.tsx` (`useProfileFieldEditor` + `ProfileFieldEditorFrame`). **Form logic:** `src/lib/profile-field-forms.ts` and `src/lib/intro-video-pick.ts` (pure, tested).

Six small modal sheets (slide-from-bottom, registered in `app/_layout.tsx`, each wrapped in `withTalentRoute(withScreenConfirmSheet(...))`), opened from the profile's "Edit" / "Add" buttons, empty states and readiness hints through `PROFILE_EDIT_TARGET_ROUTES` (`src/lib/profile-edit-routes.ts`).

## Shared behaviour
- `SheetHeader`: Cancel at the start, the section title, Save at the end (the screen's one amber fill). An intro line under the header.
- Mount → `GET /talents/me`; spinner while loading; load error with Back; 401 → sign out.
- Save is never disabled for an untouched form: the server stamps the section as answered even when nothing changed (`sectionsSavedAt`).
- Save → the shared update schema → `PATCH /talents/me` with that section only → "Profile saved." (or the redaction notice) → back. Errors show under their field and the first one is announced.
- Lists are always sent as arrays; `[]` means "none" and clears the list (never `null`).
- Cancel and the swipe-down (`usePreventRemove`) → discard confirm when edited; an open entry form with input counts as an edit.
- One Save at a time (an in-flight ref): a double tap sends once and pops once. The swipe-down stays blocked while a save runs (it does nothing then), and a successful save leaves with Save still busy, so the sheet pops exactly once.
- A body the shared schema refuses (it should not happen past the form's own checks) says "Couldn't save your changes." and announces it.

## Playing age — `/profile-playing-age` (`PlayingAgeEditor.tsx`)
- Two number fields, "Youngest age you can play" and "Oldest age you can play", from the schema's bounds, and "Clear both ages" when there is a value.
- Both empty → `{ playingAgeMin: null, playingAgeMax: null }`. Errors: one filled only, out of range, youngest above oldest.

## Training — `/profile-training` (`TrainingEditor.tsx`)
- The entries as rows (tap to edit, Remove at the end), an inline form ("What you studied", "Where" optional, "Year" optional) with Cancel and "Add to list" / "Update", and "Add training" while under the cap.
- An entry left open in the form is applied on Save. The form scrolls into view when it opens. Removing a row above the one being edited keeps the form on that entry. Tapping another row while the form has changes asks the discard question first. Empty list → `training: []` ("No training added. Save like this to say you have none.").

## Recent brands — `/profile-brands` (`RecentBrandsEditor.tsx`)
- Rows "category · month" with the brand and whether it is shown. The form: category chips, a month menu (the last 12 months and the current one, Cairo time, newest first), "Brand name" (optional) and, with a name, "Show the brand name" (off by default: producers see only the category and month).
- Only entries inside the 12-month window are shown and sent; older ones are dropped (the server drops them too). Sent newest first, at most 10. Empty list → `recentBrands: []`.

## Not open to — `/profile-not-open-to` (`NotOpenToEditor.tsx`)
- Chips for each `notOpenTo` value and a live count line ("You're open to everything on the list." when none). Nothing picked → `notOpenTo: []`. A value from a newer server that this build has no chip for is kept and sent back untouched, and is not counted.

## Measurements — `/profile-measurements` (`MeasurementsEditor.tsx`)
- Chest, waist and hips in cm (40–200), each optional; an empty field sends `null`. Out-of-range values are flagged under the field.
- UX phase B3b, once the server sends the keys (`knowsProfileExtras`: `inseamCm` present): inseam (30–130 cm), shoulders (20–80 cm) and a top size chip row (XS–XXL; tap the chosen size again to clear it). A server before B3b gets the three original fields only. Rules in `src/lib/profile-field-forms.ts`.

## Availability — `/profile-availability` (`AvailabilityEditor.tsx`)
- UX phase B3a. Opened from the owner's status pill and the Overview "Availability & travel" row.
- Work status (shown once the server has the profile phase): Open to work, Limited availability, Not available, as ticked rows. Limited and Not available show "Available from" (a day from tomorrow to 366 days ahead, Cairo) with "Remove the date"; empty means "until I change it".
- Where you can work: All Egypt, My governorate only, Selected governorates; the last lists the 27 governorates as ticked rows, at least one required.
- Old values open as their new reading (`src/shared/enums/value-mapping.ts`: BUSY until D → Not available from D + 1, NOT_LOOKING → Not available, INTERNATIONAL → All Egypt).
- Save sends only what changed from how the editor opened: an untouched INTERNATIONAL is not rewritten, an unknown stored status stays unset (no row ticked) until one is picked, and a server without the profile phase never gets a status. Governorate keys this build does not know are kept and sent back.
- A server before B3a (`knowsValueLists`: no `travelGovernorates`) is not offered Limited or Selected governorates and is sent the old values: Not available from F → `BUSY` until F − 1, with no day → `NOT_LOOKING`. Rules and the body in `src/lib/availability-form.ts` (tested).

## Intro video — `/profile-intro-video` (`IntroVideoEditor.tsx`)
- The talent's own library videos (`listMedia`) as rows with a poster, duration, the month added and, for the showreel, "Your showreel now. Picking it makes it your intro instead." (the server stops using an intro video as the showreel); "No introduction video" first. The chosen one is ticked.
- Runs on the same shell (loaded from `GET /media`), so Cancel and the swipe-down ask before dropping a change.
- Save sets (`POST /media/:id/intro`) or clears (`DELETE /media/:id/intro`) the intro, or just goes back when nothing changed. Choosing the showreel asks first: "Use your showreel as the intro?" — it stops being the showreel (the server promotes no other video), so the Acting checklist asks for one again. No videos → "Open gallery" replaces the sheet with the gallery editor.
