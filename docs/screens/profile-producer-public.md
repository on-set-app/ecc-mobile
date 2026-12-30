# Public producer profile

**Route:** `/profiles/producer/[id]` · **File:** `app/profiles/producer/[id]/index.tsx`
**Who sees it:** Any signed-in viewer (typically talent vetting a producer).

## Purpose
Company identity + about + Productions panel (verified work history). Replaced the old `/profiles/producer/[id]/reviews` destination in the Credits/Productions refactor.

## Entry points
- Producer name/credit taps (e.g. credit cards on `/profiles/talent/[id]/credits`); booking/thread surfaces.

## UI structure
- The native navigation bar: title "Producer profile", the system Back (with nothing under it, Back goes to `/(tabs)/explore`), and the "…" bar item ("More options"), the system menu with Report and Block.
- Identity block: 120pt Avatar (initials — no photo field), company name (display) + "Verified" success Tag, `RatingStars` (avg + count, sm) only when `ratingCount > 0`, meta line "City · Member since {{year}}".
- "ABOUT" card: localized company type ("Production studio" / "Casting agency" / "Freelance producer" / "Brand / advertiser") + accent website line if set.
- UX phase B3b: the governorate of a producer outside Egypt is free text and shows as stored (`governorateLabel` keeps an unlisted value as it is). A Country fact row (an unknown code shows as the code) and the portfolio links when the server sends them. Only an https link opens; anything else shows as plain text.
- **ProductionsPanel**: verified productions list with total ("{{count}} through ECC"; empty copy "New on ECC — no productions yet.").
- Owns **ReportSheet** (`subjectType: 'PRODUCER_PROFILE'`): reason chips, optional details, and the stored tick "I confirm this report is submitted in good faith."; Send waits for a reason and the tick, and `POST /reports` carries `consents` REPORT_GOOD_FAITH.

## States
- Loading spinner; error (first load only): centered message.
- Pull-to-refresh; focus-refresh errors after first success are swallowed.

## Actions & navigation out
- Load: `GET /public/producers/:id` on focus.
- Report → ReportSheet submit flow. Back → explore tab fallback.
- No other navigation from this screen (website is rendered as text, not a link).

## Notes
- Reputation stars are hidden entirely until the first rating lands (avg is null at count 0).
- The report button renders only when the route `id` param exists; the sheet's subject label falls back to undefined while loading.
