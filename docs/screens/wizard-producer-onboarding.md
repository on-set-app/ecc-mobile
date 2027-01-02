# Producer Onboarding Wizard

**Route:** `/producer-onboarding` · **File:** `app/producer-onboarding.tsx`
**Who sees it:** Signed-in PRODUCER users with role confirmed but no profile (`profileStatus === 'missing'`)

## Purpose
Three-step wizard that creates the producer profile: archetype, name + location + optional website, review.

## Entry points
- Redirect from `app/index.tsx` when role is PRODUCER and profile is missing.

## UI structure
- Header (`SetupScreen`, drawn in the page as on every setup step, DESIGN.md): the round glass Back where a step is behind, the large title, and "Sign out" trailing where the account is all there is behind.
- Step 1 "Role" — "How do you cast?": OptionRows for the four company types — "Production studio", "Casting agency", "Freelance producer", "Brand or advertiser".
- Step 2 "Profile" — "Tell us about you": name input (label switches to "Your professional name" for freelance, else "Company name"), Governorate chips (popular 4 + "Show all"), City chips (after governorate), optional "Website or link" input (helper: "IMDb, Instagram, Behance, or your own site.").
- Step 3 "Review" — "Looks good?": Surface card with Type / Name / Location / Website rows.
- Sticky bottom button: "Continue" / "Create my profile" on review.

## States
- Step validation via toast: company type required ("Choose a profile type."), name ≥ 2 chars, governorate + city, website must parse as a URL if entered ("Enter a valid URL (include https://).").
- Submitting: button spinner. Zod failure → toast list. Server errors → server-error toast.

## Actions & navigation out
- "Create my profile" → Zod `CreateProducerProfileInput` → `POST /producers/me` → `markProfilePresent()` → `router.replace('/(tabs)')`.
- On `PRODUCER_PROFILE_EXISTS` error: silently `markProfilePresent()` + `router.replace('/(tabs)')` (self-heals a returning user stuck in the wizard).
- "Back" on step 1 = sign out: `clearSession()` + `router.replace('/role-splash')`.

## Notes
- Website validation uses `new URL(...)` — a scheme is required, matching the error copy.
- UX phase B3b: the website must be an https link with a host, and a link that gives out a phone (wa.me, whatsapp.com, viber.com, viber.click and their subdomains, t.me/+<digits>) is refused under the field ("This link shares a phone number. Use another link."; `linkGivesOutPhone` in `src/lib/producer-profile-form.ts`). Sign-up sends no country, so the server takes EG and the governorate stays the picker.
- Review value rows flip `textAlign` per language (RN textAlign is physical, not logical).
