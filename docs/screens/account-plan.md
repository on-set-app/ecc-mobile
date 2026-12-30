# Plan (retired)

**Routes:** `/plan` and everything under it · **Files:** `app/plan/index.tsx`, `app/plan/[...rest].tsx`
**Who sees it:** nobody: every plan route redirects.

## Purpose
Plans are hidden until Pro is sold through the app stores; the app no longer switches plans itself. The routes stay only so old links (stored notices, pushes, shared URLs, an open stack from an older build) open Settings instead of not-found (`RetiredPlanRedirect`, `src/screens/retired/RetiredPlanRedirect.tsx`; `src/lib/notice-route.ts`).
