# Your agreements

**Route:** `/agreements` · **File:** `app/agreements.tsx`
**Who sees it:** Any signed-in talent or producer.

## Purpose
A read-only list of every stored tick and Terms / Privacy acceptance the account has given (contract B5), newest first.

## Entry points
- Settings → **Your agreements** (the row after Terms & privacy).

## UI structure
- The native navigation bar (`NativeHeader`) with the system Back.
- One list group: a row per agreement, the short name of what was agreed to ("Available for the shoot dates", "Terms of Service") and under it the date and what it was given for ("For an application"). Footer: "Every agreement you've given, newest first."
- A kind this build does not know reads "Another agreement"; an unknown context type is left out.
- "Show more" while the server has another page.

## States
- Loading and error-with-retry (`LoadStateView`); empty: "No agreements yet."
- A failed further page is said under the list; the rows stay.

## Actions & navigation out
- `GET /v1/me/consents?limit=20&cursor=…` (`listMyConsents`); each row is read on its own (`readMyConsentPage`), so one malformed row never hides the rest. Nothing can be changed here.
