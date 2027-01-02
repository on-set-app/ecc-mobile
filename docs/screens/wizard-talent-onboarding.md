# Talent Onboarding Wizard

**Route:** `/talent-onboarding` · **File:** `app/talent-onboarding.tsx`
**Who sees it:** Signed-in TALENT users with role confirmed but no profile (`profileStatus === 'missing'`)

## Purpose
Three-step wizard that creates the talent profile with the essentials (bio, extra languages, voice, gallery move to profile-edit).

## Entry points
- Redirect from `app/index.tsx` when role is TALENT and profile is missing.

## UI structure
- Header (`SetupScreen`, drawn in the page as on every setup step, DESIGN.md): the round glass Back where a step is behind, the large title, and "Sign out" trailing where the account is all there is behind.
- Step 1 "Identity" — "Tell us about yourself": Display name input, Date of birth (`DateField`, max date = today − 18y), Gender segment (Male/Female/Other), Governorate chips (Cairo/Giza/Alexandria/Qalyubia + "Show all" for the full list), City chips (appear after governorate), "Open to travel for shoots" toggle row.
- Step 2 "Craft" — "What do you do?": Categories chips (max 4, others disable at limit + "Max 4 selected" caption), Skills chips (max 30, from `TalentSkillVocabulary`), Dialects chips (multi-select, hint about upcoming voice samples), optional Height (cm) input.
- Step 3 "Review" — "Looks good?": read-only rows for Name, Born (computed age in years), Gender, Location, Categories, Skills.
- Sticky bottom button: "Continue" (steps 1–2) / "Create my profile" (review).

## States
- Per-step validation errors surface as toasts on Continue: name ≥ 2 chars, valid DOB, not underage ("Minors require guardian consent — coming soon."), gender, governorate + city, ≥ 1 category, height 100–230 if entered.
- Submitting: button spinner. Zod failure → toast list via `formatZodIssues`. Server error (incl. 409 for an existing profile) → server-error toast.

## Actions & navigation out
- "Create my profile" → Zod `CreateTalentProfileInput` → `POST /talents/me` → `markProfilePresent()` → `router.replace('/(tabs)')`.
- "Back" on step 1 = sign out: `clearSession()` + `router.replace('/role-splash')` (intentional — naive back would land on the login screen while authenticated).

## Notes
- Defaults not asked in the wizard: `languages: ['Arabic']`, `dialects: ['EGYPTIAN']` (dialects still editable in step 2); editable later in profile-edit.
- DOB stored as `YYYY-MM-DD` (sliced from the DateField ISO value); payload sends `dob` as `<date>T00:00:00.000Z`. The picker's maxDate makes the underage check a UI invariant.
- Unlike the producer wizard, a 409 here just shows a toast — no auto-recovery to `(tabs)`.

## Guardian-managed minors (B7)
- A guardian account never sees this wizard while the guardian switch is on: the root gate sends it to [guardian-setup](guardian-setup.md). If the first step's create still answers 409 `GUARDIAN_SETUP_REQUIRED`, the app re-reads the switches and goes there.
