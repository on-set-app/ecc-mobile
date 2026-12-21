# Plan (FREE / PRO)

**Routes:** `/plan` · `/plan/confirm?plan=FREE|PRO` · `/plan/updated?plan=FREE|PRO`
**Files:** `app/plan/index.tsx`, `app/plan/confirm.tsx`, `app/plan/updated.tsx`
**Who sees it:** Any signed-in talent or producer.

## Purpose
Choose the account's plan, FREE (every account's default) or PRO (contract B4). Plans cost nothing: no payment, price, receipt or trial exists, and every step says so. In this step the plan changes nothing else in the app; no feature is gated by it.

## Entry points
- Settings → **Plan** row (its value is the current plan's name).

## UI structure
- **Plan:** in-page header with Back; one line: "You're on {{plan}}. Plans are free: no payment is taken and nothing is ever charged." Then the section **Choose a plan** with a card per plan (name, what it says); the current one carries the gold "Current plan" tag, the other one "Switch to {{plan}}".
- **Confirm plan:** in-page header with Back; two fact rows ("Plan", "Charge: Nothing, it's free") with the footer "No payment is taken, and you can switch back any time."; the stored tick "I confirm my plan selection." (`ConsentTicks`); the floating dock's "Switch to {{plan}}", which waits for the tick.
- **Plan updated:** centred crew-pass art, "Plan updated", "You're on {{plan}} now. Nothing was charged.", and "Back to settings".

## States
- The plan is read from the session (`TokenPair.user.plan`, FREE when absent) and checked with `GET /v1/me/plan` each time Settings or Plan comes into focus (`useAccountPlan`); a failed check keeps the session's value.
- Confirm with no plan, or one this build does not know, goes back.
- Saving: the dock's primary spins and the tick is locked.

## Actions & navigation out
- "Switch to …" → `/plan/confirm?plan=…`.
- Confirm → `PUT /v1/me/plan { plan, consents: [PLAN_CONFIRMATION] }` → the answer is saved in the session (`setSessionPlan`) → `router.replace('/plan/updated')`. Errors are a toast: `ACCOUNT_SUSPENDED`, `CONSENT_KIND_NOT_ALLOWED`, `CONSENT_VERSION_UNKNOWN` have their own lines, anything else "Couldn't change your plan. Try again."
- Plan updated → "Back to settings" (and the Android back button) → `dismissTo('/settings')`; the swipe back is off.

## Notes
- PUT is idempotent on the server: asking for the current plan changes nothing and stores no tick. The list never offers the current plan.
