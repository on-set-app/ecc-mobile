# Guardian setup

**Route:** `/guardian-setup` · **File:** `app/guardian-setup.tsx`
**Who sees it:** a guardian account (`user.guardian`, a parent or legal guardian who chose "Parent / guardian") with no talent profile yet, only while the guardian switch is on (B7, 2026-12-21). See [the switch](README.md#guardian-managed-minors-the-switch).

## Purpose
The guardian makes their child's profile. The guardian, not the child, holds the account: every message, application and booking for the child goes through them, and nobody contacts the child directly.

## Entry points
- The root gate (`app/index.tsx`): a TALENT account with no profile goes here instead of the talent wizard when it is a guardian account and the switch is on (`talentProfileSetupRoute`).
- The talent wizard's first step: a 409 `GUARDIAN_SETUP_REQUIRED` from `POST /talents/me` re-reads the switches and comes here.

## UI structure
- Large title "Guardian-managed profile", Sign out trailing (the only way out; no back gesture).
- A note: a verified guardian manages the profile; the child is never contacted directly.
- Guardian full name (the account's name to start with), Child's display name, Child's date of birth (the picker runs from 18 years ago to today), Gender, Governorate (the EG list).
- The consent tick: "I am the parent / legal guardian and consent to manage this profile." Continue waits for it.
- Continue under the form, with the one form message above it.

## Actions & navigation out
- Continue → `POST /v1/talents/me/guardian-setup {guardianName, displayName, dob, gender, governorate, consents:[{kind:"GUARDIAN_CONSENT", version:"2026-12-21"}]}`. A 201, or a 200 repeat of the same body, is a success: the profile is marked present and the root gate takes over.
- `GUARDIAN_CHILD_AGE_INVALID` → under the date of birth. `CONSENT_REQUIRED` → under the tick. `CONSENT_VERSION_UNKNOWN` → the form message (update the app). `GUARDIAN_ACCOUNT_REQUIRED` → the form message. `TALENT_PROFILE_EXISTS` → an info toast, then on as a success. Field issues from the body echo go under their fields.
- 403 `ACCOUNT_TYPE_UNAVAILABLE` (the switch went off) → the switch is marked off and re-read; the screen shows its closed state.

## States
- Guarded like the talent wizard: signed out → the welcome screen; a typeless or non-talent account → the root gate. Not guarded on `user.guardian` or the switch, so the wizard's 409 path never loops.
- Switch off: nothing is sent; a calm line says guardian profiles are not open yet, with Try again (re-reads the switches) and Sign out. No redirect, so the root gate and this screen never bounce.

## Notes
- Decisions: `src/lib/guardian-setup.ts` (checks, body, refusal placement; never calls the server with the switch off), `src/shared/dto/guardian.ts` (the body).
- After setup the guardian's own Profile tab carries the guardian card (see [tabs-profile](tabs-profile.md)).
