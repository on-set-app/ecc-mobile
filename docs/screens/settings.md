# Settings and the pages one step in

All of these use the same frame, `SettingsPage` (`src/screens/settings/SettingsPage.tsx`): the canvas with the screen enter (`ScreenShell`), the header drawn in the page (round Back leading, compact title, optional round buttons trailing), and a scrolling body kept above the keyboard. The native bar stays hidden; Back uses `safeBack` so a cold deep link still lands somewhere.

## Settings

**Route:** `/settings` · **File:** `app/settings.tsx` · **Who:** any signed-in user. **Entry:** the settings round button on the Profile / Account tab.

One list of rows, each with its icon box and a second line saying where it stands:

| Row | Second line | Does |
|---|---|---|
| Profile / account | Edit account information | `/profile-edit` (talent) or `/producer-profile-edit` (producer) |
| Notifications (switch) | When off, everything still shows up under the bell in the app (the hint, also read by the switch) | the account's push switch (below) |
| Notifications on this device | On / Off (the device permission; none where the API is missing) | `/notification-tiers` |
| Language | the current language | switches to the other language at once (layout direction included); the hint names the target |
| Dark mode (switch) | On / Off (shown only; the switch announces its state, so there is no hint) | one switch showing the scheme on screen. Until it is touched the app follows the phone (the stored preference stays System); once flipped, Light or Dark is stored and holds, and nothing in the UI returns to following the phone (the owner's choice). A device that already stored Light or Dark keeps it (`src/lib/dark-mode-switch.ts`) |
| Motion effects (switch) | On (· Liquid Glass where glass is drawn), Reduced · still backgrounds, or reduced by the device's Reduce Motion | `src/store/motion-effects.ts`, with a toast |
| Privacy & security | Control profile visibility (talent) / Safety and reporting (producer) | `/privacy` |
| Identity verification | Verified / Not verified / the state in words, read on focus from the same sources as the Account tab (`src/lib/settings-verification.ts`: producers the verification summary, else the checks and the profile flag) | `/verify-identity` (talent) or `/verify-producer` (producer) |
| Plan | the current plan's name, FREE or PRO (read on focus, `useAccountPlan`) | `/plan` (see [account-plan](account-plan.md)) |
| Help & support | FAQs and contact | `/support` |
| Terms & privacy | Platform rules | `/legal?tab=terms` |
| Your agreements | *(none)* | `/agreements`: every stored tick and Terms / Privacy acceptance, read-only (see [account-agreements](account-agreements.md)) |
| Sign out | End session | `/sign-out` |

No contact details row.

### The push switch

The Notifications switch is the account's push setting (`GET` / `PATCH /v1/me/notification-settings` `{ pushEnabled }`, contract B8; `src/lib/push-switch.ts`, wired by `src/screens/settings/use-push-switch.ts`). With it off the server sends no push of any kind to the account; bell notifications, the unread count and the badge go on as before, and the device stays registered, so switching back on pushes again at once.

- Read on every focus of Settings. A flip shows at once and is sent; the server's answer stands. The switch is disabled while a change is on its way, and a read that started before a change, or while it was saving, never overwrites it.
- A refused change puts the switch back with a toast: the suspended line for `ACCOUNT_SUSPENDED`, otherwise what went wrong ("Couldn't change notifications. Try again.").
- Until the first read answers, when it fails, and on a server without the route (the read answers 404, JSON or not), there is no switch: one Notifications row with the device's On / Off opens `/notification-tiers`, as before B8. With the switch, that row follows it as "Notifications on this device", so the notification page (the device permission and its turn-on action) is still one tap away.

Then, alone and red with no chevron: **Delete my account** → confirm sheet → `DELETE /v1/me` → toast and sign out. A suspended account gets a sheet pointing to support (`ACCOUNT_SUSPENDED`).

Switch rows (`PrivacySwitchRow` with an icon) put the label and the hint on the switch itself, so VoiceOver and TalkBack read it as a switch with its state.

## Notifications (preferences)

**Route:** `/notification-tiers` · **File:** `app/notification-tiers.tsx`

- This device's permission as a row (On / Off, as on the Settings row): On, or Off and tappable — it does the most direct thing the OS still allows (our primer, the OS prompt, or the system Settings page; `src/lib/notification-tip.ts`).
- The three tiers (Time-sensitive, Updates, Quiet), read-only, with the footer pointing at the bell and the phone's settings. No per-tier switches, on purpose (see the file header).

## Privacy & security

**Route:** `/privacy` · **File:** `app/privacy.tsx`

- Talent: Profile visibility (`/share-visibility`) and Blocked accounts (`/blocked-accounts`). Producers have neither.
- Safety (both roles): Report a concern (`/report`).

## Help & support

**Route:** `/support` · **File:** `app/support.tsx`

- Questions as rows (How do applications work?, How do payments work?); a tap opens the answer in a read-only sheet with Done.
- Report a concern (`/report`).
- Contact support: Subject (3 to 120 characters, one line) and Message (10 to 2000), then Submit request. Submit checks both as the server will (the counts are taken after the server's own clean-up: control and invisible characters out, then trimmed) and shows what is wrong under each field. Sent: the toast "Request sent" and the form clears; otherwise what was typed stays.

### How a request is submitted

Both forms submit through `src/lib/support-requests.ts` (`submitSupportRequest`, `submitGeneralConcern`; the hook `src/screens/settings/use-support-requests.ts` wires them to the API and the device). They resolve to `'sent'`, `'handedOff'` or `'failed'` with the refusal, which the form places.

What each form sends (contract B8):

| Form | Request | Body |
|---|---|---|
| Contact support | `POST /v1/support` | `{ subject, message }`: the subject on one line, the message with its line breaks (LF), both cleaned and trimmed (`src/shared/dto/safe-text.ts`) |
| Report a concern | `POST /v1/reports` | `{ subjectType: "GENERAL", reason, notes, consents: [{ kind: "REPORT_GOOD_FAITH", version }] }`, no `subjectId`. The version is the tick's current one from the consent constants (`src/shared/constants/consents.ts`), as `REPORT_GOOD_FAITH_CONSENT` (`src/shared/dto/report.ts`) |

Reasons: Suspicious casting → `SUSPICIOUS_CASTING`, Harassment or inappropriate contact → `HARASSMENT`, Misleading profile → `FAKE_PROFILE`, Privacy concern → `PRIVACY_CONCERN`, Other → `OTHER`. Targeted reports (the report sheet and the block fallback) are unchanged by B8: a subject, a reason, optional notes and, from the report sheet, the good-faith tick in the optional `consents` (contract B5); `CreateReportInput` is a union of the two kinds, and `ReportView.subjectId` is null on a GENERAL report only.

The server may replace contact details in either text with `[hidden]`; the app shows nothing for it.

Refusals:

| Answer | Shown |
|---|---|
| 400 `VALIDATION_FAILED` on a field (`params.field`) | that field's line under it (the same words as the client-side check) |
| 400 `CONSENT_REQUIRED` (report) | under the tick box: "Your confirmation didn't reach us. Tick the box again, then send the report." |
| 400 `CONSENT_VERSION_UNKNOWN`, `CONSENT_KIND_NOT_ALLOWED` (report) | no retry can succeed (the server does not take the tick this build sends), so the report goes by email, as on an older server (below) |
| 429 `RATE_LIMITED` with `retryAfterSeconds` | above the button: "You've sent a few of these lately. You can send another in N minutes" (rounded up; past an hour, about N hours, to the nearest hour; without the seconds, "a little later") |
| 403 `ACCOUNT_SUSPENDED` | above the button: the suspended line |
| no reply, a 5xx, anything else | a toast |

**While B8 is not live.** A server without it answers 404 or 405 on `POST /v1/support`, and an older `POST /v1/reports` answers 404 / 405 or 400 `VALIDATION_FAILED` on `subjectType`. A gateway's non-JSON 404 / 405 page counts too: the B8 calls (and only they) opt in with `apiRequest`'s `nonJsonErrorAsApiError`, so every other caller still gets the parse error it always got. A report whose tick the server cannot take (`CONSENT_VERSION_UNKNOWN`, `CONSENT_KIND_NOT_ALLOWED`) goes the same way. Then, and only then, the module hands the request to the email app, addressed to support, with the subject and message filled in (the report's subject is "Report a concern: <reason>"); with no email app, a sheet gives the address with Copy address. The handoff is never `'sent'` (the app cannot know the email went out): no success toast, the form keeps the text, and an info toast says "Finish sending it in your email app.", so a safety report is not silently left unsent. Any other failure is a failure, never a handoff. The forms never mention email.

## Report a concern

**Route:** `/report` · **File:** `app/report.tsx`

- Reason chips (a radio group labelled "Reason", each chip announced checked or not): Suspicious casting, Harassment or inappropriate contact, Misleading profile, Privacy concern, Other; then Describe the concern (10 to 1000 characters).
- A tick box: "I confirm this report is submitted in good faith." (`TickBox`, announced as a checkbox), worded at the version sent (`consents.ticks.REPORT_GOOD_FAITH.<version>`, as on every stored tick).
- Submit report checks all three and shows what is missing under each (the chips, the description, the tick box), bringing the first into view. Sent: the toast "Report sent" and the page goes back; otherwise it stays with what was typed. See How a request is submitted above.
- A concern about one profile, project or message is reported from that screen (the report sheet and `POST /reports`); the page says so.

## Sign out

**Route:** `/sign-out` · **File:** `app/sign-out.tsx`

- One lone card: "Sign out of ON-SET?" / "You can sign in again at any time."
- Sign out (red) → `signOutToWelcome` (undo-window deletes flushed, stack reset to the signed-out entry). Cancel goes back.

## Terms & privacy

**Route:** `/legal` (modal) · **File:** `app/legal.tsx`

- Read-only modal with Done; title "Terms & privacy"; the sticky Terms / Privacy Policy segment.
- The Terms tab opens with the Platform principles card, then the last-updated date, the section index and the document.
