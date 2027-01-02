# End-to-end regression (iOS simulator, Maestro)

`.github/workflows/e2e.yml` runs these flows on a macOS runner against a **local** backend. It never
touches production.

## How a run works

1. **Production is blocked.** The runner points `api.on-set.app` and the other production hosts at
   `0.0.0.0`.
2. **A local backend starts.**
   - Postgres 16 and Redis come from Homebrew.
   - `ecc-backend` is checked out at `backend_ref` (default `main`), migrated and seeded with its
     demo data (`prisma/seed/fixtures.dev.ts`).
   - It runs with `NODE_ENV=development`, so every emailed code (sign-up, reset) is the fixed code
     `000000`. The backend refuses that setting in production.
   - Its secrets are random for each run. The one repository secret is `ECC_BACKEND_DEPLOY_KEY`,
     only to read `ecc-backend` once it is private (below).
3. **The app is built for the simulator.** It is a Release build with
   `EXPO_PUBLIC_API_URL=http://localhost:3000/v1`, and the run stops if the JS bundle doesn't carry
   that URL. (A Release build without it would talk to production.)
4. **The flows run.** One Mac builds the app; for all flows, up to four testers check it, three
   at a time at most (the fourth starts when one ends): English is split in order into as few
   testers as keep each near 15 flows (at most three), and one runs Arabic. `scripts/run.sh` runs each flow as its own Maestro run.
   - Before each flow, `scripts/setup.mjs` prepares what it needs through the local API: fresh
     demo accounts, an offer, a booking, a message. So every flow starts by itself, in any order.
     It also clears the local sign-in counters and keeps the demo shoot dates ahead.
   - A failed flow gets one clean second try (a new set-up, a fresh launch, and its own `RUN`, so
     02 signs up with a new email). The run's summary names every flow that needed it.
   - Screenshots, a video and Maestro's output are kept only when a job fails: 14 days, or 3 once
     this repository is private (its artifacts then count against the plan's storage, 500 MB on
     the Free plan; one failed tester's are often 300–400 MB).
   - **The repository is public, so others can see those artifacts.** Keep everything in the
     flows to demo data.

## When ecc-backend is private

The run checks out `ecc-backend`. While it is public, the run reads it without signing in. Once it
is private, the run needs a read-only deploy key for it, saved in this repository. Do this **before**
`ecc-backend` is made private, or every run (and so every TestFlight upload) stops at checkout:

1. On your computer, make a key pair with no passphrase:
   `ssh-keygen -t ed25519 -N "" -C "ecc-mobile e2e" -f ecc-backend-e2e`
2. In `ecc-backend`: Settings → Deploy keys → Add deploy key. Paste `ecc-backend-e2e.pub`.
   Leave **Allow write access** off.
3. In `ecc-mobile`: Settings → Secrets and variables → Actions → New repository secret, named
   `ECC_BACKEND_DEPLOY_KEY`. Paste the whole of `ecc-backend-e2e` (the private key, with its
   `BEGIN` and `END` lines). Then delete both files from your computer.
4. Run E2E regression by hand once (the quick set is enough). Its plan job reads the backend
   commit with the key; a key problem fails there, in seconds, before any Mac starts.

With the secret set, the run uses the key whether `ecc-backend` is public or private.
`testflight.yml` passes this one secret, and no other, to the check it runs before an upload.
Anyone who can push a branch here can run workflows that use the key, so it can read
`ecc-backend` and nothing else.

## When it runs

- **Before every TestFlight upload** (`testflight.yml`). A failure stops the upload.
  - While this repository is public: all flows. Skipped when the same app and backend commits
    already passed all flows.
  - Once it is private: the main six, 01–06 in English and in Arabic, on two Macs. Skipped when
    the same commits already passed those six (or all flows).
- **At night** (main), only while this repository is public: all flows, only when that app commit
  has not passed all flows yet.
- **On pull requests** that change `e2e/**` or these workflows: all flows, on every push, while
  this repository is public. Once it is private, they are treated like other app pull requests
  (the quick set once, when ready); run more by hand.
- **On other app pull requests:** the quick set (02, 05, 06, 07, 12) on one Mac, once, when the
  pull request is opened as ready or marked ready.
- **By hand:** Actions → E2E regression → Run workflow. You can pick the backend ref, all flows,
  the main six or the quick set, a fresh native build, and which Macs. `only` runs just the flows
  you name by number (for example `13 15`), in English and, for those that have one, Arabic: for
  working on a few flows. Such a run never counts as a pass. A private repository can still run all
  flows this way.
- **Public or private is read at the start of every run.** Public repositories run GitHub's
  standard Macs for free; a private one pays for its Mac minutes from the plan's monthly amount
  (and is stopped when that runs out, unless a payment method is set). So nobody has to change a
  setting when the repository's visibility changes.
- A run that failed because GitHub never found a Mac for a job is started again by
  `e2e-restart.yml`, up to three times. A real test failure is never restarted that way.

### Which Macs

By default every run uses GitHub's Apple-silicon Macs (`macos-26`). When those are short (GitHub's
note on a queued job: "Due to capacity constraints, jobs targeting macOS arm64 runners may
experience longer queue times"), set the repository variable `E2E_MAC` to `macos-26-intel`
(Settings → Secrets and variables → Actions → Variables). Every run after that uses GitHub's
Intel Macs, including pull requests and TestFlight's check, until the variable is removed. A run
by hand can also pick either one for itself.

- **Same Xcode (26.6) and the same flows.** The build and its testers always use the same kind
  of Mac, because a simulator app runs only on the chip it was built for. The cached native app
  is kept per chip.
- **About half as fast:** each flow takes about twice as long. The first native build on Intel
  takes about an hour; after that, builds reuse it and take minutes. The time limits are longer
  on Intel to match.
- **Three times the waits.** On Intel, a screen sometimes takes longer than a flow's wait for it
  (a first launch over a minute; a sign-up step over 20 seconds), so `run.sh` runs a copy of the
  flows with every `timeout:` multiplied by `E2E_WAIT_SCALE` (3 on Intel, 1 otherwise). A wait
  ends as soon as its screen shows, so a passing flow takes no longer.
- **Postgres and Redis come from elsewhere.** Homebrew has no ready-made packages for Intel on
  macOS 26 and would compile them, so on Intel the run takes PostgreSQL 16 from Postgres.app
  (v2.9.7, its size checked) and builds Redis 7.2.17 without TLS.

## The flows

| Flow | What it checks |
|---|---|
| 01-welcome | The three welcome slides, then Get started opens Create account |
| 02-sign-up | A new talent: Create account (with the consent tick) → Choose your account → Verify your email (code) → the talent setup's first step |
| 03-sign-up-existing-email | Create account with a taken address: the one error under Email, then "Already have an account? Sign in" |
| 04-reset-password | The seeded talent sets a password with a reset code and lands on Today |
| 05-talent-signs-in-and-applies | That talent signs in, finds the seeded extras role and applies with both ticks |
| 06-producer-reviews-and-offers | The seeded producer opens the project, shortlists the applicant and sends an offer |
| 07-talent-accepts-offer | A talent accepts an offer from Today: the booking reads Booked and the offer leaves Today |
| 08-talent-declines-offer | A talent declines an offer with a reason: the booking reads Declined, shows the reason, and the offer leaves Today |
| 09-producer-sees-answers | The producer finds an accepted offer under Booked and a declined one under "Cancelled and declined", then cancels the booking with a reason |
| 10-call-time-and-notes | The producer shares a call time and notes (a time already past is refused); the talent sees both |
| 11-after-the-shoot | After the shoot the producer marks the booking complete; the talent answers "paid on time" once, then reviews the producer |
| 12-messages | Unread mark, send, a quoted reply, pin, and a search with no result. A sent bubble shows at once, so each send must also lose its "Sending" and show no "Not sent" |
| 13-talent-setup | A new talent account sets up: each empty field's message, then gone once filled (the display name typed); no date of birth under 18 can be picked; talent types (none picked says so); photos skipped; Account ready, then Today |
| 14-producer-setup | A new producer account sets up: the missing fields' messages, a number already on another account refused under the number, then Account ready and Projects with no projects |
| 15-auth-errors | Create account without the tick, a wrong password, a wrong reset code, a too-short password: each message alone and gone once fixed, with the button tapped while the keyboard is open |
| 16-sign-out-and-return | Sign out asks first (Cancel keeps the session), Sign out, sign in again; closing and opening the app keeps the session |
| 17-create-and-submit-project | The producer makes a project and a role; Review names the missing dates and deadline and Submit stays put; without a role the draft offers Continue, not Submit; with dates and a role it goes to review, the seed's admin approves it (local admin API) and its card is Live |
| 18-rejected-project | The seeded rejected film shows the moderator's reason; Try again, dates and a deadline, a role, then Submit: in review |
| 19-manage-project | On a live project: a new deadline, a role closed, then Finish (it moves to Finished); another live project archived (Drafts, Archived); a draft deleted |
| 20-work-through-applicants | Three new applicants on a project of that try: one to Shortlist; one to Not this time and Undo (back in New), then Shortlist; one to Not this time, which goes under Rejected once sent; the two shortlisted compared; a team note; Remove from shortlist puts one back in New |
| 21-search-talent | Talent search by name (typed), then the Actor type and Female, one filter removed by its chip, a filter that finds no one, and Clear filters |
| 22-saved-talent | Save a talent from their profile; on Saved talent, remove and Undo, remove again: the list is empty, also when opened again |
| 23-invitations | The producer invites a talent to apply to two roles; the talent declines one invitation and applies to the other from it |
| 24-client-link | A client link of the shortlist with a PIN (the share sheet is closed; the PIN shows on its page); turned off, turned on, and an expired link extended by 7 days |
| 25-project-team | The owner invites the second producer as a Viewer; they accept and see no project menu and no Add role; the owner removes them |
| 26-unverified-producer | The unverified producer: talent search locked, the go-live note on Review, the National ID's two sides from the photo library, then In review on Verification and in the note |
| 27-search-roles | The talent's role search ("E2E") with the filters Cairo and Actor (each a chip, counted on Filters) finds the seeded film's wife role; Cairo removed by its chip; Alexandria finds nothing; the empty state's Clear filters takes filters and search off |
| 28-saved-roles | A role saved from its page (Saved roles counts 2), the closed one under Closed; remove and Undo, remove again; Remove all for the closed ones: the list is empty, also when opened again |
| 29-roles-you-cant-apply-to | A role applied to (Submitted, View application); a role closed while the talent fills in the application (the send is refused, and its page then shows it as closed, with no Apply); a saved role closed since, and a role whose deadline passed: "This isn't available any more." |
| 30-my-applications | An application's segments (none under Offers), its timeline (received, seen by the producer, no outcome yet), Withdraw confirmed: Withdrawn, and gone from Submitted |
| 31-edit-profile | A new display name saved (Edit profile shows it); an unsaved bio: Back asks first, Keep editing keeps it, Discard changes drops it; Producer preview shows the saved name, not the bio, and no edit button |
| 32-photos-and-skills | Manage media: a photo from the library, made the cover; the old one removed; a fourth Digital (its month asked first) fills the group (4 of 4, no Add row). Skills: a search with no match, then Swimming picked and saved |
| 33-block-a-producer | Block from a chat: the sheet names the accepted booking it cancels and the neutral notice; blocked (the toast counts the booking, the chat locks); unblocked (the chat stays closed); the application reads Withdrawn |
| 34-notifications | Notices from real events (shortlisted, a message, an offer) read Unread; one opened goes to My applications and is read; Mark all as read; a new talent's empty bell, with nothing to mark |
| 35-settings | Settings: the language switched to the other one and back (the page's words and direction follow at once), dark mode on and off; no plan, Pro, Upgrade or self-tape anywhere on Profile, Settings or a role page |
| 36-privacy | A new talent hides their profile in Privacy & security: the producer's talent search no longer finds them; public again, and it does |
| 37-delete-account | A throwaway talent deletes their account: the warning (Cancel keeps it), then the account is locked and signing in with it is refused |
| 38-help-and-legal | Help & support: an FAQ answer, the contact form's messages (empty, too short) then a request sent; Report a concern's messages, then a report sent; Terms & privacy (both documents); Your agreements lists the report's tick |
| 39-links-and-lost-connection | Old and invite links through the app's scheme open the right page (signed out and in), an unknown path shows the not-found page; with the backend stopped, Your agreements shows the connection error, and Try again works once it is back |
| 40-talent-tour | Every main talent screen opens and its main button is in reach: Today, the bell and an offer; Roles, Filters, Saved roles and My applications; Messages and a chat; Profile, Edit profile and Settings. The large title collapses as the list scrolls on Today, Roles (after Applied and back to All) and Profile. Also at the largest text size |
| 41-producer-tour | The same for the producer: Projects, New project, the bell, a project and its applicants; Talent, a search and a profile's Invite to project; Messages and a chat; Account, Company profile and Settings. The large title collapses as the list scrolls on Talent and Account. Also at the largest text size |

- **Large titles:** `flows/common/large-title-collapses.yaml` scrolls a tab root and checks its navigation bar (iOS names it by the title) is no longer the expanded bar's height (106 pt on the test iPhone). At the largest text size the expanded bar is taller than that, so the check passes there without proving anything; the default size run is the one that counts.
- Arabic runs 01–07, 12, 13, 14, 17, 21, 27, 35, 40 and 41.
- **Large text:** a flow with the line `# e2e: large-text` (40 and 41) runs a second time with
  the simulator's text at the largest accessibility size (`xcrun simctl ui … content_size
  accessibility-extra-large`), as "<flow> (large text)" in the summary, with its own tries and its
  screenshots in `screens-large`. `run.sh` sets the size only around that Maestro run and puts it
  back to the default after it, pass or fail, and again when it exits.
- **Accounts:** seeded demo accounts only. The set-up script picks each flow's talents (an unused
  one where the flow needs a fresh start) and gives them the run's password. The producer is
  `studio@demo.on-set.app`; 25 and 26 also use the unverified `newproducer@demo.on-set.app`.
- 13, 14, 28–34, 36, 37 and 40 start from a new account the set-up script makes through the local
  API as the app does (Create account, a name, Choose your account, the email verified with the
  fixed code), at a new `@demo.on-set.app` address on every try. 28–34, 36, 37 and 40 also get a
  talent profile, so they sign in to Today; 37 deletes only its own new account, never a seeded
  one. Phone numbers come from the seed's demo block (`+201000000…`).
- **Projects:** 19, 20, 23–25, 28–30, 33, 34, 40 and 41 get projects made for that try alone, so a
  second try never meets the first one's changes. 18 puts the seeded rejected film back as the seed made it.
- **Moderation:** the seed's admin (`admin@onset.dev`) approves projects through the local admin
  API: the set-up's own projects, and 17's from the flow (`flows/scripts/approve-project.js`). A
  seed made without `SEED_ADMIN_PASSWORD` leaves the admin with no password; the set-up then gives
  it the run's.
- **Photo library:** 26 adds `media/demo-document.png` (a plain colour, no photo of anyone) to the
  simulator's library and picks it for both sides of an ID; 32 adds it too and picks it for a
  portfolio photo and a Digital. 32's set-up uploads the same image through the local API (the
  backend's development media stub, local only) for the photos the talent already has.
- **Closing and deadlines:** 28 and 29 close roles as the producer would (Close role, through the
  API); 29's script `flows/scripts/close-role.js` does it while the application form is open.
  29's late role has its project's deadline moved to yesterday in the local database, as time
  would.
- **Blocking:** 33 blocks the verified producer from the talent's own new account, whose booking
  with them is the one the block cancels; the producer is told only that the talent is no longer
  available. Unblocking leaves the chat closed, as the backend does.
- **Notifications:** 34's notices come from the events themselves (the producer's shortlist,
  message and offer through the API); none is written into the database.
- **Links:** 39 opens links with the app's `onset://` scheme. Universal links
  (`https://on-set.app/…`) can't open on the runner, which sends on-set.app nowhere, so their paths
  (the old reset link, an invite) go through the scheme too.
- **Lost connection:** 39 stops the local backend in the middle of the flow and starts it again
  (`flows/scripts/backend-switch.js` asks `scripts/backend-switch.mjs`, which `run.sh` starts for
  that flow's tries only). Stopping the process makes the app's requests fail at once, as with no
  connection. After each try, pass or fail, `run.sh` makes sure the backend is healthy again before
  anything else runs. The switch stops only a backend it can start again: `node <script>.js` run
  from a folder with a `.env`, as the workflow starts it; started again the same way, its output
  is appended to `$OUT/backend.log`.

## Selecting elements

The flows select by the app's own copy:

- `strings.json` maps each variable a flow uses (for example `${SIGN_IN}`) to an i18n key.
- `scripts/strings-env.mjs` reads that key from `src/i18n/locales/<lang>.json` and passes it to
  Maestro as a regular expression.
- So one flow serves both languages, and a copy change moves the test with it.
- A renamed or removed key fails the run at the start, with the key's name.

Where text alone can't pick the right element, the control carries a `testID`:

| testID | Element |
|---|---|
| `auth-code-input` | The 6-digit code field (`src/screens/auth/CodeInput.tsx`) |
| `signup-full-name` | Full name on Create account (`app/auth/signup.tsx`) |
| `signup-consent` | The consent tick's box on Create account (`src/components/ConsentCheckbox.tsx`); its sentence holds the Terms and Privacy links |
| `booking-status` | The booking's status tag (`app/bookings/[id].tsx`, `src/screens/booking/TalentBookingBody.tsx`) |
| `messages-unread` | An unread conversation's row in Messages (`app/(tabs)/messages.tsx`) |
| `accept-offer-confirm` | The confirm button in the accept-offer sheet (`src/screens/booking/AcceptOfferSheet.tsx`) |
| `setup-display-name` | Display name in the talent setup (`src/screens/talent-wizard/BasicsStep.tsx`); its label reads the same |
| `setup-dob` | Date of birth in the talent setup (`BasicsStep.tsx`); its label reads the same |
| `setup-location` | Governorate / city in the talent setup and City in the producer setup (`BasicsStep.tsx`, `app/producer-onboarding.tsx`, through `src/screens/location/LocationField.tsx`); their labels read the same |
| `setup-account-type` | Account type in the producer setup (`src/screens/setup/AccountTypeField.tsx`); its label reads the same |
| `setup-company-name` | The company or professional name in the producer setup (`app/producer-onboarding.tsx`); its label changes with the account type |
| `project-card` | A project's card on Projects (`src/screens/projects/ProjectRow.tsx`); "Needs you" rows can name a project too |
| `shoot-dates` | The shoot dates field in Edit project (`src/screens/projects/ProjectForm.tsx`); it is named "Shoot dates", like its heading |
| `support-subject` | Subject on Help & support (`app/support.tsx`); its label reads the same |
| `support-message` | Message on Help & support (`app/support.tsx`); its label reads the same |
| `report-details` | The details on Report a concern (`app/report.tsx`); its label reads the same |

Keep these IDs when redesigning those screens.

iOS reads some elements as one combined label, so the flows match those with `.*text.*`:

- rows that read several lines (for example "role · project, status");
- multiline text fields, whose label and placeholder read as one ("Reason, optional Optional
  reason").

Maestro's `hideKeyboard` can't close a multiline field's keyboard, so after typing in one a flow
taps a heading or Back instead.

What the flows meet after a sign-in or a saved reset (`flows/common/after-sign-in.yaml`):

- **Your name:** an account with no name is asked for one first (`app/auth/name.tsx`). The seeded demo accounts have none, so the first sign-in of each in a run fills it.
- **The notification primer:** a full screen on the first arrival at home while the OS permission is undetermined (`app/notification-primer.tsx`). The flows find it by its footnote and choose "Not now" (a talent's Today can show its own "Not now", on the modeling type card).

The simulator keeps an English keyboard in both languages: Maestro types through the keyboard, and an Arabic keyboard drops Latin letters. For the same reason the flows type only Latin text (the role search uses the seeded projects' "[E2E]" tag), 13's display name included: an Arabic name pasted through Maestro came out with its letters out of order. So the talent a producer searches for by name (21–23 and 41) is never a seeded one, whose name is Arabic: the set-up makes a talent for the try named "E2E <word> <letter and six digits>", and the producer types the letter and digits, which only that talent has.

Each flow is its own Maestro run (`scripts/run.sh`). When one fails, the job log shows the screen it stopped on and its last steps with how long each took (`scripts/failed-steps.py`), so a failure can be read without the uploaded screenshots.

Two things the test Macs do, handled where they can't hide an app problem:

- **The first launch after a boot is slow.** Clearing the app's data took about a minute there, and a tap once waited 56 seconds for the screen, so the first flow often lost its first try. Before the first flow in each language, `run.sh` opens the app once and waits for Welcome (`flows/common/warm-up.yaml`). It taps nothing, so a Sign in that really stops answering still fails the flows. A warm-up that fails is only a warning.
- **Typed text can lose letters.** Once the sign-in email kept only its first letter. The shared steps check the typed email, password (one dot for each letter) and "Your name" in their fields, and type a value again once if letters are missing. Each retype is a warning in the job log (`typed text lost letters in the email field…`), counted in the run's summary, so it can be told apart from an app that drops text.

## Running it on a Mac

You need Xcode, Maestro 2.13.0, and the backend running locally with `OTP_DEV_FIXED_CODE=000000`
and its seed.

1. Build and install the app on a booted simulator.
2. Set `UDID`, `APP` (the `.app` path), `APP_ID`, `OUT`, `E2E_LANGUAGES`, `E2E_CODE`,
   `E2E_PASSWORD`, `E2E_API` and `E2E_DATABASE_URL` (the local database) the way `e2e.yml` does.
   `E2E_FLOWS` picks flows; unset runs them all.
3. Run `e2e/scripts/run.sh`.
