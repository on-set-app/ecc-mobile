# Talent profile (owner and producer layout)

**Routes:** `/me` (owner, `app/(tabs)/me.tsx`) · `/profiles/talent/[id]` (producer and preview, `app/profiles/talent/[id]/index.tsx`)
**Layout:** `TalentProfileView` (`src/screens/talent-profile/`), one layout in three modes. What shows in each mode is decided in `src/lib/profile-view-model.ts`; the tabs come from `src/lib/profile-tabs.ts`. Both are pure and tested.

## Modes
- **owner**: the talent's own Profile tab. Title "My profile" with a round Settings button.
- **producer**: a pushed screen with a round back button (mirrored in RTL) and a round "more" button (Report) floating over the top. The route draws the `FloatingActionBar`.
- **preview**: the owner's "Preview profile", `/profiles/talent/[id]?preview=1`. Same as producer, but with no actions (no more button, no action bar, no report sheet). The projection is done on the device with `asProducerSees` (age hidden when the talent hides it, using the age switches from the owner's own `/talents/me` profile; governorate-only city hidden; owner-only fields removed). Back falls back to `/(tabs)/me`.

## UI structure (top to bottom)
- **Hero pager** (`ProfileHeroPager`): width follows the screen, height 420/358 (owner) or 440/358 (producer), corners `radius.hero`. Shows the shot label and month chip, the "1/4" counter, compact previous/next RoundButtons (mirrored in RTL), page dots, and the owner's "Edit photos" pill (goes to the gallery editor). It pages with a swipe in reading direction (rules in `src/lib/hero-swipe.ts`) and preloads the neighbouring photos. For screen readers it is an adjustable element: the name is the label, and the position and shot are the value, announced on every page change. The cover always leads. A tap opens the full-screen `MediaViewerModal`.
- **Identity**: name, age (hidden for hideAge or minors), verified tick (only with `idVerifiedAt`), founding-talent tag, type line, city, "Photos from <month>".
- **Stats card**: Height / cm · Playing age (falls back to Age, hidden when age is hidden) · Rating (hidden with no reviews).
- **Owner only**: Edit profile (the screen's one amber fill) + Preview profile (outline), then one "Complete your profile" card with the next step.
- **Segment tabs**: Overview plus the talent's work types (Acting, Commercial, Modeling). Hidden when there is only one tab. A producer never sees an empty tab.
- **Overview**: About, Skills, Videos (non-showreel videos, both modes), then:
  - owner: "Manage your profile" rows, Reviews & credits, Links, and the account rows (`ownerSlot`);
  - producer: Languages & dialects, Look & sizes, Availability & travel, Reviews & credits, Links.
  - Reviews & credits: rating with the recommend share, "Trust checks · n of 4 checks done" (the owner's opens their own checks, a producer's passes the talent id), and the ON-SET credits count.
  - A talent without an Acting tab gets the showreel (after Skills) and the credits (before Reviews & credits) here, when there are any. A talent without a Modeling tab gets their digitals at the end of the hero.
- **Acting**: showreel card (plays in `ReelViewer`), ON-SET credits tagged "ON-SET" with "Show all" (goes to `/profiles/talent/[id]/credits`), outside credits.
- **Commercial**: look changes the talent accepts.
- **Modeling**: what they model, digitals, measurements.

The owner gets an empty state with an action wherever the producer would get nothing.

## Producer action bar
- Primary: amber "Invite to project". It opens `InviteToApplySheet`.
- When the talent already applied or was invited to every open role, it becomes an inert "Applied", with a fuller screen-reader label.
- Save and Share wait for a backend. The scroll is padded with `useFloatingActionBarInset`.

## Privacy
The producer layout never renders bloodType, maritalStatus, educationLevel or allergies (`withoutProducerHiddenFields`), even if an older server sends them.

## States
- Loading and error keep the native header (back bar). The ready state hides it and draws its own round buttons.
- Pull to refresh. After the first load, a failed focus refresh keeps the rendered data.

## Data
- Producer and preview: `GET /public/talents/:id` (embeds `credits` and `creditsTotal`).
- Owner: `getOwnTalentProfile()`, plus a quiet public fetch for the ON-SET credits.
- Waiting for the backend: `playingAgeMin` and `playingAgeMax` (stats), `chestCm`, `waistCm` and `hipsCm` (measurements), an availability field (the availability pill), Save and Share, and more than one digitals photo.
