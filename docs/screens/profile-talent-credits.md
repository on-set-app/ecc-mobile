# Talent credits drilldown

**Route:** `/profiles/talent/[id]/credits` · **File:** `app/profiles/talent/[id]/credits.tsx`
**Who sees it:** Any signed-in viewer of a talent's public profile.

## Purpose
Paginated full work history (credits) for a talent — reached when the embedded CreditsPanel cap (5) is exceeded.

## Entry points
- "Show all {{count}}" link in the CreditsPanel on `/profiles/talent/[id]`.

## UI structure
- Header: back ("Back", `safeBack` → `/(tabs)/explore`).
- Title "Credits" (display).
- Credit cards (tappable): uppercase project title + month/year of completion, meta line (role title · project type), producer company name + "Verified" Tag when applicable.
- Infinite scroll: near-bottom (<200pt) triggers the next page; small spinner under the list while loading more. Pull-to-refresh resets to page 1.

## States
- Loading spinner; error (first load only): centered message.
- Empty: card "No credits yet — first ECC booking will appear here."
- Pagination failures are silent (existing list stays; refresh recovers).

## Actions & navigation out
- Load: `GET /public/talents/:id/credits?limit=20` (cursor-based; `cursor` param for subsequent pages).
- Card tap → `/profiles/producer/[id]` for the credit's producer (a11y label "View {{company}}").

## Notes
- Pagination uses a ref-based in-flight lock plus a functional state update that drops stale pages if a refresh changed the cursor mid-flight (documented race guard).
- Credits are keyed by `bookingId`.
