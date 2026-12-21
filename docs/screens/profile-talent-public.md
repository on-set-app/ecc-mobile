# Talent profile (owner and producer layout)

**Routes:** `/me` (owner, `app/(tabs)/me.tsx`) · `/profiles/talent/[id]` (producer and preview, `app/profiles/talent/[id]/index.tsx`)
**Layout:** `TalentProfileView` (`src/screens/talent-profile/`), one layout in three modes. What shows in each mode is decided in `src/lib/profile-view-model.ts`; the tabs come from `src/lib/profile-tabs.ts`. Both are pure and tested.

## Modes
- **owner**: the talent's own Profile tab. Title "My profile" with a round Settings button.
- **producer**: a pushed screen with a round back button (mirrored in RTL) and a round "more" button (Report) floating over the top. The route draws the `FloatingActionBar`.
- **preview**: the owner's "Preview profile", `/profiles/talent/[id]?preview=1`. Same as producer, but with no actions (no more button, no action bar, no report sheet). The projection is done on the device with `asProducerSees` (age hidden when the talent hides it, using the age switches from the owner's own `/talents/me` profile; governorate-only city hidden; owner-only fields removed). Back falls back to `/(tabs)/me`.

## UI structure (top to bottom)
- **Hero pager** (`ProfileHeroPager`): width follows the screen, height 420/358 (owner) or 440/358 (producer), corners `radius.hero`. Shows the shot label and month chip, the "1/4" counter, compact previous/next RoundButtons (mirrored in RTL), page dots, and the owner's "Edit photos" pill (goes to the gallery editor). It pages with a swipe in reading direction (rules in `src/lib/hero-swipe.ts`) and preloads the neighbouring photos. For screen readers it is an adjustable element: the name is the label, and the position and shot are the value, announced on every page change. The cover always leads. A tap opens the full-screen `MediaViewerModal`.
- **Identity**: name, age (hidden for hideAge or minors), verified tick (only with `idVerifiedAt`), founding-talent tag, type line, city with the availability pill at the end of the row, "Photos from <month>".
- **Availability pill** (`AvailabilityPill`, from `availabilityStatus` and `busyUntil`): "Open to work" (success tone), "Busy until <day>" (warning tone) or "Not looking" (neutral). Hidden when the server doesn't send the status. For the owner it is a button: a menu with Open / Busy until… / Not looking, and Busy asks for a day (today to today + 365, Cairo time) in a sheet. Save in the Busy sheet stays disabled until the day is in the window. The owner's screen writes it optimistically through `updateTalentProfile`, one request at a time (`src/lib/single-flight-sync.ts`); a failure puts back the last status the server confirmed, with a toast. Every write carries `availabilityStatus` (never a lone `busyUntil`); OPEN and NOT_LOOKING don't send `busyUntil` and the server clears it. A BUSY with no date reads as OPEN; a status this build doesn't know shows its raw value in the neutral tone. The pill grows with large text (min height, no fixed height).
- **Stats card**: Height / cm · Playing age `playingAgeMin–playingAgeMax` (falls back to Age when there is no range; Age is hidden when the age is hidden) · Rating (hidden with no reviews).
- **Owner only**: Edit profile (the screen's one amber fill) + Preview profile (outline), then one "Complete your profile" card with the next step.
- **Segment tabs**: Overview plus the talent's work types (Acting, Commercial, Modeling; the category → tab map is the shared `talentTabs` in `src/shared/taxonomy/profile.ts`). Hidden when there is only one tab. A producer never sees an empty tab.
- **Readiness card** (owner only, first on each work-type tab, from `readiness[tab]`): "Acting profile · n of total", a progress bar, and the next missing item as a hint. The hint is pressable, with a chevron, and opens that item's editor (`READINESS_EDIT_TARGET` → `PROFILE_EDIT_TARGET_ROUTES`). Done → "Ready. You rank first for … roles that fit you." Never shown to producers or in preview.
- **Overview**: Introduction video (the asset with `isIntro`; the owner sees "Introduction video" with an add state when they have none, a producer sees "Meet <first name>"), About, Skills, Videos (videos that are neither the showreel nor the intro, both modes), then:
  - owner: "Manage your profile" rows, Reviews & credits, Links, and the account rows (`ownerSlot`);
  - producer: Languages & dialects, Look & sizes, Availability & travel, Reviews & credits, Links.
  - Reviews & credits: rating with the recommend share, "Trust checks · n of 4 checks done" (the owner's opens their own checks, a producer's passes the talent id), and the ON-SET credits count.
  - A talent without an Acting tab gets the showreel (after Skills) and the credits (before Reviews & credits) here, when there are any. A talent without a Modeling tab gets their digitals at the end of the hero.
- **Acting**: Playing age (`playingAgeMin`–`playingAgeMax` years; the owner also sees a line with their real age), showreel card (plays in `ReelViewer`), Training (`training[]`: name, then "place · year"), ON-SET credits tagged "ON-SET" with "Show all" (goes to `/profiles/talent/[id]/credits`), outside credits.
- **Commercial**: Natural photos (`NATURAL` shot type, up to 6, three across, each with its capture month), Brands in the last 12 months (`recentBrands[]`: "category · brand" (an unknown category reads as Other) and the month, newest first, only months inside the 12-month window; "none" when the talent answered with an empty list), look changes the talent accepts ("none" when saved with nothing picked), Not open to (`notOpenTo[]` chips; "none" for an empty list).
- **Modeling**: what they model, digitals (up to 4 once the server knows the profile phase, else 1; the owner's Add tile shows while there is room and leads to the gallery), measurements (height, sizes, and `chestCm`, `waistCm`, `hipsCm` when sent).

The owner gets an empty state wherever the producer would get nothing. Its action button opens the editor for that field (`PROFILE_EDIT_TARGET_ROUTES`; see [profile-field-editors](profile-field-editors.md) and [profile-work-types](profile-work-types.md)). Empty states for the new fields (playing age, training, natural photos, brands, not open to, intro video) only show when the server sends the field, so an older server doesn't ask for things it can't save.

## Producer action bar
- Primary: amber "Invite to project". It opens `InviteToApplySheet`.
- When the talent already applied or was invited to every open role, it becomes an inert "Applied", with a fuller screen-reader label.
- Secondary: a bookmark Save toggle (`saveTalent` / `unsaveTalent`, `POST`/`DELETE /talents/:id/save`). It reads `saved` from the profile, flips optimistically and writes one request at a time (`src/lib/single-flight-sync.ts`); a failure puts back the last value the server confirmed, with a toast (e.g. `SAVED_TALENT_LIMIT` → "You've saved as many talent as you can…"). A fresh profile read while nothing is in flight wins, so unsaving from the Saved list shows on return. Its label is always "Save <name>"; the selected state says whether the talent is saved. Shown whenever the server sends `saved`: beside Invite, or alone (no primary) when there is no invite action.
- Secondary: Share (UI/UX step 4b), the system share sheet with the talent's public link. Shown only when the link opens for anyone: the no-signup web profile is live (`IS_PUBLIC_PROFILE_WEB_LIVE`) and the profile is public (`canShareProfileLink`). The producer's read does not carry `visibility` yet, so Share stays hidden for now.
- `InviteToApplySheet` ("Invite to apply"): one line names who the role is for, each project is a titled group of its open roles, roles already applied to or invited to show as taken, and the footnote says the talent decides whether to apply. The scroll is padded with `useFloatingActionBarInset`.

## Privacy
The producer layout never renders bloodType, maritalStatus, educationLevel or allergies: `withoutProducerHiddenFields` removes the keys, even if an older server sends them. `readiness`, `sectionsSavedAt` and `saved` are owner/viewer state: preview drops them and derives `tabReady` from readiness. Preview also applies the brand rule (`recentBrandsAsProducerSees`): months outside the window go, and the brand name shows only when `showBrand` is true (otherwise just the category). Preview keeps chest/waist/hips, as a verified producer would see them.

## States
- Loading and error draw the page header (round Back, "Talent profile"). The ready state draws its own round buttons over the hero.
- Pull to refresh. After the first load, a failed focus refresh keeps the rendered data.

## Data
- Producer and preview: `GET /public/talents/:id` (embeds `credits` and `creditsTotal`).
- Owner: `getOwnTalentProfile()`, plus a quiet public fetch for the ON-SET credits.
- Profile-phase fields (all optional on the read side, shared schemas in `src/shared/dto/talent.ts`): `playingAgeMin/Max`, `training`, `notOpenTo`, `recentBrands`, `chestCm/waistCm/hipsCm`, `availabilityStatus`, `busyUntil`, `readiness`, `sectionsSavedAt`, `tabReady`, `saved`; media `isIntro` and the `NATURAL` shot type. `availabilityStatus` being present is how the app knows the server has the profile phase (`knowsProfilePhase`).
- Intro video: `setIntroVideo` / `clearIntroVideo` (`POST`/`DELETE /media/:id/intro`, 200 with the asset); shot labels: `relabelMedia` (`PATCH /media/:id`). A full photo slot answers 409 `MEDIA_SLOT_FULL {shotType, max}`, from the upload URL request too, before any upload.
- Writes use `CreateTalentProfileInput` / `UpdateTalentProfileInput`, refined schemas built from the unrefined `TalentProfileFields` (use that one for `.shape`, `.pick`, `.extend`, `.partial`).
