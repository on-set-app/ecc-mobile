# Join, sign up, sign in, reset, name

**Routes:** `/welcome`, `/auth/join` (param `role`: `talent` | `producer`), `/auth/email-signup` (param `role`), `/auth/signin`, `/auth/reset-password` (param `token`; the universal link `https://on-set.app/reset-password?token=…` redirects here through `app/reset-password.tsx`), `/auth/signup` (the name step)
**Who sees them:** signed-out users; the name step is the first screen of a new (or nameless) signed-in account
**Replaces:** the phone / email-code (OTP) screens. `/auth/email`, `/auth/verify`, `/auth/account-type` and `/auth/login` are redirects kept for old links (`legacyAuthRedirect`).

## Flow
- Welcome: Join as talent, Join as producer, Sign in.
- Join: (talent) Referral code field, "(optional)" unless the server requires a code; Continue with Apple (Apple's own button, iOS), Continue with Google, Continue with email; "By continuing, you agree to the Terms and Privacy Policy." Continuing is the consent.
- Sign up with email: email + password (8–128 characters) → `POST /v1/auth/password/signup`.
- Sign in: Apple / Google, then email + password → `POST /v1/auth/password/login`; Forgot password? sends a reset link (neutral answer).
- Set a new password: `POST /v1/auth/password/reset`, which signs the user in. Opened while signed in, it first asks to sign out.
- Name step: full name (2–120) and, for talent, an optional stage name → `PATCH /v1/me`. Then the root gate (role confirm, onboarding, home).

## Where the decisions live
- Calls: `src/lib/auth-client.ts`; shapes: `src/shared/dto/auth.ts`.
- Routing after a token pair: `src/lib/post-auth.ts` (`postAuthDestination`, `accountHasNoName`, `postAuthCleanup`).
- Field rules and refusal placement: `src/lib/password-auth.ts`.
- Who may see the /auth screens: `src/lib/auth-stack-access.ts`.
- Reset link token: `src/lib/reset-link.ts`.

## Gotchas
- The root gate (`app/index.tsx`) sends a session whose `user.fullName` is null or blank to the name step, so closing the app there doesn't skip it.
- Errors sit under their field or above the button, never in a toast.
