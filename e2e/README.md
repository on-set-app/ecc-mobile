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
   - Its secrets are random for each run, and no repository secret is used.
3. **The app is built for the simulator.** It is a Release build with
   `EXPO_PUBLIC_API_URL=http://localhost:3000/v1`, and the run stops if the JS bundle doesn't carry
   that URL. (A Release build without it would talk to production.)
4. **The flows run.** `scripts/run.sh` runs the flows in `flows/` once in English and once in
   Arabic, switching the device language between runs.
   - Each language gets screenshots of every screen it reaches, a video and a JUnit report.
   - All of it is kept as the run's artifact for 14 days.
   - **The repository is public, so others can see that artifact.** Keep everything in the flows
     to demo data.

## When it runs

- **By hand:** Actions → E2E regression → Run workflow. You can pick the backend ref and the
  languages.
- **On pull requests** that change `e2e/**` or the workflow.
- **Before every TestFlight upload** (`testflight.yml`). A failure stops the upload.

## The flows

| Flow | What it checks |
|---|---|
| 01-welcome | The three welcome slides, then Get started opens Create account |
| 02-sign-up | A new talent: Create account (with the consent tick) → Choose your account → Verify your email (code) → the talent setup's first step |
| 03-sign-up-existing-email | Create account with a taken address: the one error under Email, then "Already have an account? Sign in" |
| 04-reset-password | The seeded talent sets a password with a reset code and lands on Today |
| 05-talent-signs-in-and-applies | That talent signs in, finds the seeded extras role and applies with both ticks |
| 06-producer-reviews-and-offers | The seeded producer (reset code) opens the project, shortlists the applicant and sends an offer |

- **Talents:** the English run uses `sara@demo.on-set.app`; the Arabic run uses
  `mohamed@demo.on-set.app`, so each run reviews its own new application.
- **Producer:** `studio@demo.on-set.app` in both runs.

## Selecting elements

The flows select by the app's own copy:

- `strings.json` maps each variable a flow uses (for example `${SIGN_IN}`) to an i18n key.
- `scripts/strings-env.mjs` reads that key from `src/i18n/locales/<lang>.json` and passes it to
  Maestro as a regular expression.
- So one flow serves both languages, and a copy change moves the test with it.
- A renamed or removed key fails the run at the start, with the key's name.

Three controls have no text of their own to select by, so they carry a `testID`:

| testID | Field |
|---|---|
| `auth-code-input` | The 6-digit code field (`src/screens/auth/CodeInput.tsx`) |
| `signup-full-name` | Full name on Create account (`app/auth/signup.tsx`) |
| `signup-consent` | The consent tick's box on Create account (`src/components/ConsentCheckbox.tsx`); its sentence holds the Terms and Privacy links |

Keep these IDs when redesigning those screens.

What the flows meet after a sign-in or a saved reset (`flows/common/after-sign-in.yaml`):

- **Your name:** an account with no name is asked for one first (`app/auth/name.tsx`). The seeded demo accounts have none, so the first sign-in of each in a run fills it.
- **The notification primer:** a full screen on the first arrival at home while the OS permission is undetermined (`app/notification-primer.tsx`). The flows choose "Not now".

The simulator keeps an English keyboard in both languages: Maestro types through the keyboard, and an Arabic keyboard drops Latin letters. For the same reason the flows type only Latin text (the role search uses the seeded projects' "[E2E]" tag).

Each flow is its own Maestro run (`scripts/run.sh`). When one fails, the job log shows the screen it stopped on and its last steps with how long each took (`scripts/failed-steps.py`), so a failure can be read without the uploaded screenshots.

## Running it on a Mac

You need Xcode, Maestro 2.13.0, and the backend running locally with `OTP_DEV_FIXED_CODE=000000`
and its seed.

1. Build and install the app on a booted simulator.
2. Set `UDID`, `APP` (the `.app` path), `APP_ID`, `OUT`, `E2E_LANGUAGES`, `E2E_CODE` and
   `E2E_PASSWORD` the way `e2e.yml` does.
3. Run `e2e/scripts/run.sh`.
