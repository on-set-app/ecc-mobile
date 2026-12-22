# Welcome (three slides)

**Route:** `/welcome` · **File:** `app/welcome.tsx`
**Who sees it:** every signed-out session (the root gate sends it here; a sign-out lands here too)
**Replaces:** `/intro` (merged into Welcome, B1 2026-12-21) and the old Welcome page (logo, Join as talent / producer, Sign in).

## UI structure
- Three photos (`assets/images/welcome-portrait-{1,2,3}.webp`), the top 78% of the screen, fading into a warm ground with an amber glow; each drifts slowly (`DriftView`) and the glow plays (`assets/images/welcome-glow.webp`). Both are still under the system Reduce Motion setting. The same in light and dark.
  1. "Some have a project" — Get discovered for your talent, wherever you are in Egypt.
  2. "Some are what’s missing" — Explore film, advertising, modeling and creative projects across Egypt.
  3. "Time to meet, ON-SET" — Connect directly with emerging talent and build your next project.
- Top: the "ON-SET." wordmark (start) and a glass Skip (end), on every slide. No language toggle: before sign-in the app follows the phone's language or the one already chosen; switching lives in Settings.
- Bottom: one frosted panel (`MediaPanel`) with the page dots, the slide's white title and line, Continue (Get started on the last slide) and a glass Sign in (Button `media`, the same in both themes). With large text the panel scrolls.
- The dots: a tap pages on. For a screen reader they are one adjustable control, "Welcome slides, slide 2 of 3": swipe up or down (increment / decrement) to move between slides. It stays enabled on the last slide so a screen reader can move back.

## Actions & navigation out
- Continue → next slide. Get started and Skip → Create account (`/auth/signup`). Sign in → `/auth/signin`.
- Skip, Get started and Sign in mark the slides seen on this device (`src/lib/intro.ts`).

## States
- The first signed-out launch opens on slide 1; after the slides were seen, or after a sign-out in this launch, Welcome opens on the last slide (`welcomeOpeningSlide`, `src/lib/intro-gate.ts`).
- A signed-in session that deep-links here goes to the root gate (`useSignedOutScreenGuard`).

## Notes
- The pager is left to right in both languages; in Arabic slide 1 is the rightmost page (`src/lib/intro-slides.ts`). No `I18nManager`.
- The layers between photo and panel are in `src/design/intro-scrim.ts`. Text sits on the panel, whose veil holds AA over a black or a white photo (`scripts/check-contrast.ts`, the media tones).
- Skip, Get started and Sign in write `ecc.intro.seen.v3`; v3 (2026-12-22) shows the redrawn slides once more on every phone, and the v1 and v2 keys are removed at start-up.
