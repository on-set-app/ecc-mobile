# Round 4 set 2 — backend ↔ mobile contract

Written by the mobile session on 2026-12-12 from the owner's answers. The backend and mobile sessions
can't see each other's code, so they meet here. Implement exactly this. If one side finds a point
can't work, it says so in its PR description and **does not invent a different shape**; the owner
reconciles. Copy this file unchanged into `ecc-backend` `docs/round-4/`.

Set 2 ships as three mobile PRs:
1. **PR 1** — email-first sign-up, intro photo screens, account-type screen, Calendar removal.
   Needs **Part 1** below.
2. **PR 2** — producer sign-up and business verification. Needs **Part 2** (a draft: the backend
   confirms or corrects the names in its PR before mobile PR 2 starts).
3. **PR 3** — icon motion and the Liquid Glass tab bar. No backend work.

Error envelope and conventions are as in `SET1-CONTRACT.md`. Everything is additive: round-3 and
set-1 builds keep working.

## Owner decisions this contract rests on (2026-12-12)
- The app asks for the email first and says right away when it already has an account. Showing
  that before the code is checked is accepted, **with rate limiting**.
- One role per email. An existing email goes to sign-in and uses the account's own role; there is
  no role-mismatch screen.
- Order: intro photos → email → code → account-type screen (**new users only**) → the rest of
  sign-up. Existing accounts never pick a role.
- Consent is taken only on the account-type screen.
- First-launch language follows the phone: English when the phone is set to English, Arabic
  otherwise.
- Producer documents — company: Commercial Registry certificate, Tax ID and the representative's
  ID are required; business licence and agency credentials are optional. An individual producer
  with no company needs only their ID.
- A producer approval expires 12 months after it was granted. Live projects stay live; new projects
  can't go live until the producer re-verifies.
- Producers can skip verification, but their first project can't go live until approved.

---

## Part 1 — email-first sign-up (mobile PR 1)

> **Update 2026-12-16 — the app no longer calls `POST /v1/auth/email/status`.** Owner feedback on
> TestFlight build 17.1: the entry screen should offer a clear **Sign up / Sign in** choice, as
> most apps do, and the "You already have an account" step after the email should go.
> - The endpoint in §1.1 **stays on the backend unchanged** (older builds still call it); the app
>   has dropped the call, its client function and its port of `EmailStatusInput` /
>   `EmailStatusResult`.
> - New mobile flow, replacing §1.4 step 2: intro photos → entry (`/welcome`: **Sign up**, **Sign
>   in**) → email → request code → verify without `signup`, the same for both buttons:
>   - signed in → in. An existing email on Sign up just signs in.
>   - `SIGNUP_REQUIRED` → account type → name → verify with `signup` (same code) → `auth/role` →
>     onboarding. An unknown email on Sign in moves into sign-up, with one line on the
>     account-type screen saying there is no account for the address yet.
> - Nothing in §1.2 or §1.3 changes, and no backend change is needed. The app's handling of
>   throttled calls is unchanged: on `otp/request` and `otp/verify` a 429
>   (`OTP_TOO_MANY_ATTEMPTS` with `retryAfterSeconds`, `RATE_LIMITED`, or a bare throttler 429)
>   shows the "too many requests" line under the field, and `OTP_RESEND_COOLDOWN` drives the
>   resend timer.
> - Why it is safe to drop: the status answer only ever chose what the email screen said. The
>   verify answers already sorted the user, which is why a failed status check was allowed to cost
>   nothing.

### 1.1 New endpoint: email status
- `POST /v1/auth/email/status`, anonymous.
- Body: `{ "email": string }`, validated like `OtpRequestInput.email` (`LoginEmail`: trimmed,
  lower-cased, ≤ 254).
- 200: `{ "exists": boolean }`.
  - `exists` is `true` exactly when the email belongs to a **finished** account, using the same
    definition of "finished" the backend chose for `ACCOUNT_EXISTS` in set 1. Admin accounts count
    as existing (sign-in then answers `ADMIN_AUTH_REQUIRED` as today).
  - No role, name or any other field is returned.
- It sends no email and creates nothing.
- **Rate limiting:** throttled per IP and per email with the existing throttler; a 429 has the same
  shape as today's throttled auth calls. The backend picks the limits and states them in its PR.
- Invalid email: the existing validation error shape.
- Shared DTO names: `EmailStatusInput`, `EmailStatusResult`.

### 1.2 Existing endpoints — behaviour mobile relies on (no change expected)
- `POST /v1/auth/otp/request` sends a code whether or not the email has an account.
- `POST /v1/auth/otp/verify` **without** `signup`:
  - existing account → signs in;
  - no (finished) account → `SIGNUP_REQUIRED`, and the code **stays usable**.
- `POST /v1/auth/otp/verify` **with** `signup: { fullName, consent }`:
  - no account → creates it (unchanged);
  - finished account → `409 ACCOUNT_EXISTS` (set 1), kept as the safety net for a race.
- `POST /v1/auth/role` confirms the role after the account is created (unchanged).

### 1.3 The one thing to check: how long the code stays usable
In the new order a new user verifies the code, then reads the account-type screen (role + consent,
with the Terms and Privacy links), types their name, and only then does the app call verify again
with the `signup` block and the **same code**.
- The backend states in its PR how long a code stays usable after a `SIGNUP_REQUIRED` answer.
- If that is under **15 minutes**, extend it for that case only (a code that has already been
  checked as correct for an email with no account), without loosening attempt limits.
- Mobile handles `OTP_EXPIRED` / `OTP_INVALID` at that last step by sending a new code and asking
  for it again, keeping what the user entered.

### 1.4 Mobile flow (for reference)
1. Intro photos (until the first sign-in on the device) → email entry.
2. Email → `email/status`.
   - `exists: true` → "You already have an account" under the field with **Sign in** → request
     code → verify without `signup` → in.
   - `exists: false` → request code → verify without `signup` → `SIGNUP_REQUIRED` →
     account-type screen (Talent / Producer or Agency, consent) → name → verify with `signup` →
     `auth/role` → onboarding for that role.
   - `email/status` fails (offline, 429, old server without the route) → the app carries on as
     `exists: false`; the verify answers above still sort the user correctly.
3. Consent versions travel in the `signup` block as today.

---

## Part 2 — producer sign-up and business verification (mobile PR 2) — DRAFT

> **Final names (2026-12-13), as reported by the backend session for ecc-backend PR #17.** Where
> the draft below differs, these win; mobile PR 2 is built to them. The mobile session cannot read
> the backend repo, so these are the names as relayed, not as read from its code.
> - `entityType: "COMPANY" | "INDIVIDUAL"` on the producer profile.
> - Kinds added: `TAX_ID`, `REPRESENTATIVE_ID`, `BUSINESS_LICENSE`, `AGENCY_CREDENTIALS`.
>   `TAX_ID` carries `taxIdNumber` (9 digits).
> - `GET /v1/verifications/me/summary` → `{ state, approvedAt, expiresAt, missingKinds }`.
>   The app falls back to the set-1 rows when this answers 404.
> - `producerIdMethod: "DIDIT" | "UPLOAD"` is on the identity config response (not the summary);
>   the app treats an absent value as `UPLOAD`.
> - `VERIFICATION_ALREADY_APPROVED` (409, `params: { kind, renewableFrom }`); renewal opens 30 days
>   before the 12-month expiry.
> - `PRODUCER_VERIFICATION_REQUIRED` is returned only on admin approve, never to the app's calls.
> - Open: whether `VERIFICATION_PENDING_EXISTS` is per kind or per account. The app assumes per kind.

The backend owns the shared types; where a name below collides with existing code, the backend
picks the final name, lists it in its PR, and mobile follows.

### 2.1 Producer kind
- `ProducerProfile` gains `entityType: "COMPANY" | "INDIVIDUAL"` (additive; existing rows default
  to `COMPANY`, except `companyType: "freelance"` → `INDIVIDUAL`).
- Create/update producer profile inputs accept `entityType`.

### 2.2 Verification kinds (additive to `VerificationKindValues`)
| Kind | Who | Required |
|---|---|---|
| `COMMERCIAL_REGISTRY` (exists) | company | yes |
| `TAX_ID` (new) | company | yes |
| `REPRESENTATIVE_ID` (new, two-sided document) | company | yes |
| `BUSINESS_LICENSE` (new) | company | no |
| `AGENCY_CREDENTIALS` (new) | company | no |
| `NATIONAL_ID` / `PASSPORT` (exist) | individual producer | yes, one of them |

- New kinds are document kinds and use the existing document-upload flow
  (`CreateVerificationDocUrlInput` → `CreateVerificationInput`).
- `TAX_ID` also carries the number as text; the backend names the field.
- Whether an individual producer's ID goes through the Didit flow talent uses or a document upload
  is the backend's call; say which in the PR. Mobile shows whichever
  `GET /v1/verifications/me` and the identity config make possible.
- Existing producer kinds (`FILM_SYNDICATE`, `PORTFOLIO_URL`, `REFERENCE`) stay valid for rows
  already filed; whether they still count toward approval is the backend's call, stated in the PR.

### 2.3 Producer verification state (one place the app reads)
- A read the producer app already makes (own producer profile, or a small new
  `GET /v1/verifications/me/summary`) exposes:
  - `state: "NOT_SUBMITTED" | "PENDING" | "APPROVED" | "REJECTED" | "EXPIRED"`;
  - `approvedAt` and `expiresAt` (ISO, null unless approved or expired);
  - `missingKinds: VerificationKind[]` — required kinds not yet filed or rejected.
- `APPROVED` means every required kind for the producer's `entityType` is approved.
- `expiresAt` = `approvedAt` + 12 months. After it, `state` is `EXPIRED`.
- `VerificationView` rows keep the set-1 fields; `EXPIRED` is already a known status.

### 2.4 Publish gate
- Submitting or publishing a project when the producer's state is not `APPROVED`:
  - first project, never approved → the project can be created and submitted for review but does
    not go live; the existing first-project admin review carries it;
  - `EXPIRED` → new projects can't go live. Projects already live stay live and editable.
- A refusal uses a new code `PRODUCER_VERIFICATION_REQUIRED` (409) with
  `params: { state }`. The backend says in its PR exactly which calls return it.
- Notifications: an "approval expires soon" and an "approval expired" notice, `actionRoute`
  `/verify-producer`. Timing is the backend's call.

### 2.5 Admin
- The review screen shows `entityType`, every filed kind with its documents, and approves or
  rejects each kind. Admin repo work is tracked by the backend session.

---

## Not in this contract
- Calendar removal is mobile-only: the app stops calling the calendar endpoints. The backend may
  leave them in place.
- PR 3 (icon motion, Liquid Glass tab bar) is mobile-only.
