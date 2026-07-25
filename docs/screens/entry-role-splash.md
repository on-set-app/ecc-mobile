# Role Splash (pre-auth role pick)

**Route:** `/role-splash` · **File:** `app/role-splash.tsx`
**Who sees it:** Signed-out users who have completed onboarding

## Purpose
Pre-auth gate: user declares intent (Talent vs Producer) before phone auth. The choice is stored locally as a "prelaunch role" and auto-confirmed after OTP verification.

## Entry points
- Redirect from `app/index.tsx` when `signed-out` and `onboarded === true`.
- `router.replace` from `/onboarding` (Get started / Skip / Sign in).
- Landing point after sign-out flows (wizard step-1 back, 401 handling in edit screens).

## UI structure
- Hero display text: "What brings you here?".
- Two glass cards (each card is the CTA, tap-to-advance):
  - "I'm Talent" — "Actor, model, extra, dancer, or voice artist." + talent illustration.
  - "I'm a Producer" — "Casting for a film, series, ad, or event." + producer illustration.
- Bottom text link: "I already have an account".

## States
- While a pick is pending: tapped card title shows "…", both cards disabled (other card dimmed to 0.55 opacity). No error state — storage write only.

## Actions & navigation out
- Tap a role card → `setPrelaunchRole(role)` (local store, no API) → `router.push('/auth/phone')`.
- "I already have an account" → `router.push('/auth/phone')` without setting a role.

## Notes
- Card art capped at min(30% screen width, 132pt) so the sign-in link stays above the fold on iPhone SE.
- The prelaunch role only pre-fills; the server-side role is set later via `POST /auth/role` (from `/auth/verify` or `/role`).
