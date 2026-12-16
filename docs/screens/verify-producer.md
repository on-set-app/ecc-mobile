# Producer Verification

**Route:** `/verify-producer` (modal, slide-from-bottom) · **File:** `app/verify-producer.tsx`
**Who sees it:** Signed-in PRODUCER users (typically unverified)

## Purpose
Submit a verification request: pick a verification type, paste a reviewable public URL, optionally add a note.

## Entry points
- `router.push('/verify-producer')` from the producer Account tab (`app/(tabs)/me.tsx`, `onVerify` — the verification status card).

## UI structure
- Top bar: "Cancel" left, centered title "Verify".
- Header: "Verify your account" + "Verified producers reach talent directly. Pick what fits, then paste a link we can review."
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
