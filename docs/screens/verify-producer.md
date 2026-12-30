# Producer Verification

## Status page (`/verify-producer`, and the talent's `/verify-identity`)

**File:** `src/screens/verification/VerificationStatusScreen.tsx` (routes `app/verify-producer/index.tsx`, `app/verify-identity/index.tsx`).

- Frame: `SettingsPage` — the native navigation bar, system Back leading (`safeBack` → `/(tabs)`), title "Verification"; loading and error-with-retry states in the body; pull to refresh; refetched on every focus.
- Body: the producer checklist (server with the verification summary) or the list of checks with one action (Start / Resubmit / …). Approved and rejected notices land here.
- Entry points: Settings → Identity verification (its second line is the account's state), the producer Account tab's verification row, notice routes.

## Submit form (`/verify-producer/submit`)

**Route:** `/verify-producer/submit` (pushed page) · **File:** `app/verify-producer/submit.tsx`
**Who sees it:** Signed-in PRODUCER users (typically unverified)

## Purpose
Submit a verification request: pick a verification type, paste a reviewable public URL, optionally add a note.

## Entry points
- The status page's actions (above).

## UI structure
- The native navigation bar (`SettingsPage`): title "Verify your account" and the system Back.
- Lead: "Verified producers reach talent directly. Pick what fits, then paste a link we can review."
- "Verification type" — OptionRows for the 4 kinds: "Film Syndicate license" (strongest signal), "Commercial Registry", "Portfolio" (IMDb/company site/Behance), "Industry reference".
- Once a kind is picked: "Document or profile URL" input (placeholder varies per kind; helper "Paste a public link we can open…") + optional note input ("Anything we should know?", 500-char cap).
- "Submit for review" primary button (disabled until kind picked and URL non-empty).
- Footer caption: "Reviews usually land within 2 working days. We will email you when a decision is made."

## States
- No kind on submit → toast "Pick one type to continue." Zod failures (`CreateVerificationInput`, e.g. invalid URL) → toast list.
- Submitting: button spinner.
- `VERIFICATION_PENDING_EXISTS` → toast "You already have a request under review." Other errors → server-error toast.

## Actions & navigation out
- "Submit for review" → `POST /verifications` → success toast "Verification submitted. We will review it shortly." → `safeBack(router, '/(tabs)')`. Producer home re-fetches its verification list on focus and shows a pending card.
- "Cancel" → `safeBack(router, '/(tabs)')`.

## Notes
- URL/note fields are hidden entirely until a kind is selected.
- Note is trimmed and sent as `undefined` when empty; hard-capped at 500 chars in `onChangeText`.
