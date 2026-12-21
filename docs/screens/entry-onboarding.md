# Welcome (three slides)

**Route:** `/welcome` · **File:** `app/welcome.tsx`
**Who sees it:** every signed-out session (the root gate sends it here; a sign-out lands here too)
**Replaces:** `/intro` (merged into Welcome, B1 2026-12-21) and the old Welcome page (logo, Join as talent / producer, Sign in).

## UI structure
- Three full-screen photos (`assets/images/intro/`), each with a live headline and one line, drifting slowly through `MotionBackdrop` (still under Reduce Motion):
  1. "Some have a project" — Get discovered for your talent, wherever you are in Egypt.
  2. "Some are what's missing" — Explore film, advertising, modeling and creative projects across Egypt.
  3. "Time to meet, ON-SET" — Connect directly with emerging talent and build your next project.
- Top: the language button (start), Skip (end; hidden on the last slide, where Get started says the same).
- Bottom: the page dots, Continue (Get started on the last slide), Sign in.
- The dots: a tap pages on. For a screen reader they are one adjustable control, "Welcome slides, slide 2 of 3": swipe up or down (increment / decrement) to move between slides. It stays enabled on the last slide so a screen reader can move back.

## Actions & navigation out
- Continue → next slide. Get started and Skip → Create account (`/auth/signup`). Sign in → `/auth/signin`.
- Skip, Get started and Sign in mark the slides seen on this device (`src/lib/intro.ts`).

## States
- The first signed-out launch opens on slide 1; after the slides were seen, or after a sign-out in this launch, Welcome opens on the last slide (`welcomeOpeningSlide`, `src/lib/intro-gate.ts`).
- A signed-in session that deep-links here goes to the root gate (`useSignedOutScreenGuard`).

## Notes
- The pager is left to right in both languages; in Arabic slide 1 is the rightmost page (`src/lib/intro-slides.ts`). No `I18nManager`.
- Text over the photos sits on the shared scrim (`src/design/intro-scrim.ts`), checked for contrast in light and dark.
