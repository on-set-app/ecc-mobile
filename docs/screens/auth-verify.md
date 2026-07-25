# OTP Verify

**Route:** `/auth/verify` (param: `phone`) · **File:** `app/auth/verify.tsx`
**Who sees it:** Signed-out users who just requested an OTP on `/auth/phone`

## Purpose
Verify the 6-digit SMS code, establish the session, and (when a prelaunch role exists) auto-confirm the role so the `/role` screen is skipped.

## Entry points
- `router.push` from `/auth/phone` after a successful OTP request, with `phone` as a search param.

## UI structure
- "Change number" text button (top) → `safeBack` with `/auth/phone` fallback.
- Optional accent eyebrow "For Talent" / "For Producers" (prelaunch role).
- Header: "Enter the code" + "We sent a 6-digit code to <phone>".
- Six OTP boxes (active box gets accent border) backed by a hidden auto-focused TextInput (`oneTimeCode` / `sms-otp` autofill); tapping the boxes refocuses it.
- Bottom: "Confirm" primary button (disabled until 6 digits), then either countdown caption "Resend in {{seconds}}s" (starts at 30) or "Resend code" link.

## States
- Submitting: boxes pulse in a staggered wave (no spinner clutter) + button loading. Auto-submits when the 6th digit lands.
- Errors (toast, code cleared + input refocused): "Code expired. Request a new one." (`OTP_EXPIRED`), "Incorrect code. Try again." (`OTP_INVALID`), "Too many requests. Wait a bit." (`OTP_TOO_MANY_ATTEMPTS` or 429), generic, or network.

## Actions & navigation out
- Submit (auto or "Confirm") → `POST /auth/otp/verify` → `setSession(pair)`; then if prelaunch role set and `pair.user.roleConfirmed` false → `POST /auth/role` + `markRoleConfirmed` (failure swallowed; user lands on `/role` to retry) → `router.replace('/')`.
- "Resend code" → `POST /auth/otp/request` (same phone), resets 30s timer and clears the code.
- "Change number" → `safeBack(router, '/auth/phone')`.

## Notes
- RTL: OTP row renders `row-reverse` when Arabic is active but `I18nManager.isRTL` hasn't flipped, so the active-box highlight tracks typing direction.
- The auto role-confirm exists because no new JWT is issued by `POST /auth/role`; without `markRoleConfirmed` a returning user would be bounced to `/role` and re-onboarded (then 409).
