# Choose your account

**Route:** `/role` · **File:** `app/role.tsx`
**Who sees it:** a signed-in account whose type is not chosen yet (`roleConfirmed === false`): every new account, right after sign-up (B1, 2026-12-21).

## Entry points
- The root gate (`app/index.tsx`) and every role guard send a typeless session here.
- A 403 `ACCOUNT_TYPE_REQUIRED` from any call (`src/lib/account-type-required.ts`) marks the session typeless and reopens the root gate.

## UI structure
- Large title "Choose your account", Sign out trailing (the only way out; no back gesture).
- Three rows: Talent (actor, model, creator or voice talent), Producer (cast and manage creative projects), Parent / guardian (manage a child profile safely). With the guardian switch off (see [the switch](README.md#guardian-managed-minors-the-switch)) that row is drawn disabled with "Coming soon" and never sent; on, it is a choice and sends `type: "GUARDIAN"`.
- The Referral code field, for Talent, when the server requires a code or refused the one sent.
- Continue, disabled until a row is chosen.

## Actions & navigation out
- Continue → `POST /v1/auth/account-type {type, referralCode?, deviceId?}`. A talent's call carries the code typed on Create account (kept in the sign-up draft) or from an invite link, and this install's id. The answer is a new session, stored at once; then `router.replace('/')` lets the root gate go on (Verify email, profile setup).
- `REFERRAL_CODE_REQUIRED` / `_INVALID` / `REFERRAL_EMAIL_NOT_ALLOWED` → the field shows, saying why.
- `ACCOUNT_TYPE_UNAVAILABLE` → the switch is marked off and re-read, Parent / guardian goes back to "Coming soon", and a calm line above the button says so. `ACCOUNT_TYPE_ALREADY_SET` (chosen elsewhere) → refresh the session and go on.

## Notes
- The app no longer calls `POST /v1/auth/role`.
- A guardian account's session carries `user.guardian`; the root gate then sends it to [guardian-setup](guardian-setup.md) instead of the talent wizard.
- Decisions: `src/lib/code-auth.ts` (`accountTypeChoices`, `accountTypeOutcome`), `src/lib/referral-signup.ts` (`accountTypeReferralCode`).
