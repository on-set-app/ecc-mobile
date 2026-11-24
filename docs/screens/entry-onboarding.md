# App Onboarding (intro slides)

**Route:** `/onboarding` · **File:** `app/onboarding.tsx`
**Who sees it:** Signed-out users who have never completed onboarding (`session.onboarded === false`)

## Purpose
Three-slide marketing intro to the platform (talent, producers, Arabic-first) before pushing the user into role selection and auth.

## Entry points
- Redirect from `app/index.tsx` when session is `signed-out` and `onboarded` is false.

## UI structure
- Top row: language toggle ("العربية" / EN) left, "Skip" right.
- Horizontal paged FlatList of 3 slides, each: a Between takes `PageIllustration` (production-papers / comp-card / self-tape, 168pt) + eyebrow ("For talent" / "For producers" / "Arabic-first") + display title + body. Titles/bodies animate on scroll (reanimated).
- Bottom: animated progress dots, primary CTA "Get started" (full-width, lg), text link "Have an account? Sign in".

## States
- No loading/error states — fully local. Slide index tracked via viewability; dots stretch to the active slide.

## Actions & navigation out
- "Get started" → advances to next slide; on the last slide → `markOnboarded()` then `router.replace('/role-splash')`.
- "Skip" and "Have an account? Sign in" → same: `markOnboarded()` + replace `/role-splash`.
- Language toggle → `i18n.changeLanguage` + `applyRtlAndMaybeReload` (may reload the JS bundle when direction flips).
- No API calls.

## Notes
- RTL: FlatList is `inverted` when language isn't `en`; dots row flips direction when Arabic is active but `I18nManager.isRTL` hasn't flipped yet.
- Flipping locale can reload the whole JS bundle so the new layout direction takes effect (see `src/i18n/index.ts`).
