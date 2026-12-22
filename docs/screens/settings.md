# Settings and the pages one step in

All of these use the same frame, `SettingsPage` (`src/screens/settings/SettingsPage.tsx`): the canvas with the screen enter (`ScreenShell`), the header drawn in the page (round Back leading, compact title, optional round buttons trailing), and a scrolling body kept above the keyboard. The native bar stays hidden; Back uses `safeBack` so a cold deep link still lands somewhere.

## Settings

**Route:** `/settings` · **File:** `app/settings.tsx` · **Who:** any signed-in user. **Entry:** the settings round button on the Profile / Account tab.

One list of rows, each with its icon box and a second line saying where it stands:

| Row | Second line | Does |
|---|---|---|
| Profile / account | Edit account information | `/profile-edit` (talent) or `/producer-profile-edit` (producer) |
| Notifications | On / Off (the device permission; none where the API is missing) | `/notification-tiers` |
| Language | the current language | switches to the other language at once (layout direction included); the hint names the target |
| Dark mode (switch) | On / Off (shown only; the switch announces its state, so there is no hint) | one switch showing the scheme on screen. Until it is touched the app follows the phone (the stored preference stays System); once flipped, Light or Dark is stored and holds, and nothing in the UI returns to following the phone (the owner's choice). A device that already stored Light or Dark keeps it (`src/lib/dark-mode-switch.ts`) |
| Motion effects (switch) | On (· Liquid Glass where glass is drawn), Reduced · still backgrounds, or reduced by the device's Reduce Motion | `src/store/motion-effects.ts`, with a toast |
| Privacy & security | Control profile visibility (talent) / Safety and reporting (producer) | `/privacy` |
| Identity verification | Verified / Not verified / the state in words, read on focus from the same sources as the Account tab (`src/lib/settings-verification.ts`: producers the verification summary, else the checks and the profile flag) | `/verify-identity` (talent) or `/verify-producer` (producer) |
| *(Subscription: the plan row, added by the plans work, goes here)* | | |
| Help & support | FAQs and contact | `/support` |
| Terms & privacy | Platform rules | `/legal?tab=terms` |
| Sign out | End session | `/sign-out` |

No contact details row, and no push On/Off row here yet: that waits for the account's push preference on the backend; today's device permission row stays on Notifications.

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
- Contact support: Subject and Message, then Submit request (enabled once both are filled). The form clears only when the request is known to have arrived; otherwise what was typed stays.

### How a request is submitted

Both forms submit through `src/lib/support-requests.ts` (`submitSupportRequest`, `submitGeneralConcern`; the hook `src/screens/settings/use-support-requests.ts` wires them to the device). Until the support endpoint (`POST /v1/support`) and general reports (`POST /v1/reports` without a target) exist, the module hands the request to the email app, addressed to support, with the subject and message filled in; with no email app, a sheet gives the address with Copy address. The submit functions return `'sent' | 'handedOff' | 'failed'`; the email handoff is never `'sent'` (the app cannot know the email went out), so no success toast is shown and the form keeps the text. Instead a handoff shows an info toast, "Finish sending it in your email app.", so a safety report is not silently left unsent; it is part of the interim path (raised in the hook on `'handedOff'`) and goes away with the endpoints, which bring the success toasts. The forms themselves never mention email, so moving to the endpoints changes only the module and the hook.

## Report a concern

**Route:** `/report` · **File:** `app/report.tsx`

- Reason chips (a radio group labelled "Reason", each chip announced checked or not): Suspicious casting, Harassment or inappropriate contact, Misleading profile, Privacy concern, Other; then Describe the concern.
- A tick box: "I confirm this report is submitted in good faith." (`TickBox`, announced as a checkbox).
- Submit report, enabled once a reason is picked, the description is filled and the box is ticked. The page goes back only when the report is known to have arrived; otherwise it stays with what was typed. See How a request is submitted above.
- A concern about one profile, project or message is reported from that screen (the report sheet and `POST /reports`); the page says so.

## Sign out

**Route:** `/sign-out` · **File:** `app/sign-out.tsx`

- One lone card: "Sign out of ON-SET?" / "You can sign in again at any time."
- Sign out (red) → `signOutToWelcome` (undo-window deletes flushed, stack reset to the signed-out entry). Cancel goes back.

## Terms & privacy

**Route:** `/legal` (modal) · **File:** `app/legal.tsx`

- Read-only modal with Done; title "Terms & privacy"; the sticky Terms / Privacy Policy segment.
- The Terms tab opens with the Platform principles card, then the last-updated date, the section index and the document.
