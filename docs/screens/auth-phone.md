# Phone Entry (request OTP)

**Route:** `/auth/phone` · **File:** `app/auth/phone.tsx`
**Who sees it:** Signed-out users (from role splash or sign-in link; also the root screen after sign-out)

## Purpose
Collect an Egyptian mobile number and request an SMS OTP.

## Entry points
- `router.push` from `/role-splash` (role card or "I already have an account").
- Root of a fresh stack after sign-out (no history to pop).

## UI structure
- Decorative `ParticleField` behind the form (non-interactive).
- "Back" text button (top) → `safeBack` with `/role-splash` fallback.
- Optional accent eyebrow "For Talent" / "For Producers" when a prelaunch role is set.
- Header: "Your phone" + "We'll send you a verification code by SMS."
- Input "Mobile number" with "+20 " baked into the value; placeholder `+20 1XX XXX XXXX`; helper "Egyptian numbers only (010, 011, 012, 015)."
- Bottom: "Send code" primary button (disabled until valid) + caption "By continuing you agree to the Terms and Privacy Policy."

## States
- Typing: helper shown while empty/valid; inline error "Invalid number. Check the format." once >3 digits and not parseable (field turns red).
- Submitting: button spinner. Errors via toast: rate limit ("Too many requests. Wait a bit." for `OTP_TOO_MANY_ATTEMPTS` or HTTP 429), network ("Check your internet connection." for status 0 / non-ApiError), otherwise generic server toast.

## Actions & navigation out
- "Send code" → validates with Zod `OtpRequestInput` (`+20` + 10 digits) → `POST /auth/otp/request` → `router.push('/auth/verify?phone=<E164>')`.
- "Back" → `safeBack(router, '/role-splash')`.

## Notes
- "+20 " prefix is rendered inside the TextInput value (single text renderer — avoids iOS font/baseline mismatch); `stripPhonePrefix` tolerates edits into the prefix and caps at 11 digits (maxLength 15 incl. prefix).
- `toEgyptianE164` strips a leading `0` and prepends `+20`.
