# Create account, Sign in, Forgot and Reset password, Verify email, name

**Routes:** `/auth/signup` (Create account), `/auth/signin`, `/auth/forgot`, `/auth/reset` (param `email`), `/verify-email`, `/auth/name`
**Who sees them:** the `/auth/*` screens are signed out (the name step is the exception: a new signed-in account with no name); Verify email is a signed-in account with its type chosen.
**Retired:** `/auth/join`, `/auth/email-signup` (folded into Create account), the reset link (`/auth/reset-password?token=…` and the universal link `https://on-set.app/reset-password?token=…` both open Forgot password with a "reset links don't work any more" notice). `/auth/email`, `/auth/verify`, `/auth/account-type` and `/auth/login` are redirects kept for old links (`legacyAuthRedirect`).

## Flow (B1, 2026-12-21)
- **Create account:** Apple / Google at the top, then full name, email, password (8–128), Referral code (talent's invite code; optional unless the server requires one), "I agree to the Terms and Privacy Policy" and "I am 18 or older" — both ticks required, for the email form and for Apple / Google. A note says children's accounts are made by a parent or guardian. `POST /v1/auth/password/signup` without a role, with `consent.ageConfirmationVersion: "2026-12-21"`; the name is saved with `PATCH /v1/me`. `EMAIL_IN_USE` offers "Sign in with this email".
- **Sign in:** "Welcome back to ON-SET.", Apple / Google, email + password (`POST /v1/auth/password/login`), Forgot password? (carries the typed address), "New to ON-SET?" Create account. There is no email-code sign-in.
- **Forgot password:** email → `POST /v1/auth/password/forgot` (204 either way) → Reset password.
- **Reset password:** the 6-digit code from the email (one-time-code autofill; Arabic-Indic digits and spaces are accepted and sent normalised) and the new password → `POST /v1/auth/password/reset {email, code, newPassword}`, which signs in. "Send a new code" waits 30 s after each send (the app's own countdown). `RESET_CODE_INVALID` is said under the code with "Send a new code"; `WEAK_PASSWORD` under the password (by `params.reason`); `ACCOUNT_LOCKED`, `AUTH_BUSY` and the 429 limit above the button.
- **After any sign-in or sign-up**, the root gate (`app/index.tsx`, `signedInStep`): no name → name step; type not chosen → Choose your account (`/role`, see entry-role-select); a password sign-up on this device still unverified → Verify email; then the profile setup.
- **Verify email:** the server emails a code on arrival (`POST /v1/auth/email/verify/send`); Verify (`POST /v1/auth/email/verify`; a returned `session` replaces the tokens at once); Send a new code (30 s, or the server's `OTP_RESEND_COOLDOWN` wait); Skip for now. `OTP_INVALID` / `OTP_EXPIRED` / `OTP_TOO_MANY_ATTEMPTS` are said under the code (the last two offer a new code); `EMAIL_ALREADY_VERIFIED` reads `GET /v1/me` and goes on. Offered once per sign-up (`src/store/email-verify-offer.ts`).
- **Name step:** after an Apple or Google sign-up that brought no name.

## Where the decisions live
- Calls: `src/lib/auth-client.ts`; shapes: `src/shared/dto/auth.ts`.
- Field rules and refusal placement: `src/lib/password-auth.ts`, `src/lib/code-auth.ts`, `src/lib/one-time-code.ts`, `src/lib/resend-cooldown.ts`.
- Routing after a token pair: `src/lib/post-auth.ts` (`signedInStep`, `postAuthDestination`); the screens' shared finish: `src/screens/auth/useAuthFinish.ts`.
- Who may see the /auth screens: `src/lib/auth-stack-access.ts`.
- Shared frame: `src/screens/auth/AuthScreen.tsx` (ScreenShell, ScreenHeader, KeyboardAvoider, pinned footer).

## Gotchas
- Errors sit under their field or above the button, never in a toast; VoiceOver announces them (`useFormErrors`).
- Codes and email addresses are left to right in both languages.
- A 403 `ACCOUNT_TYPE_REQUIRED` from any call marks the session typeless and reopens the root gate, which sends it to Choose your account (`src/lib/account-type-required.ts`).
