# Edit Producer Profile

**Route:** `/producer-profile-edit` (modal, slide-from-bottom) · **File:** `app/producer-profile-edit.tsx`
**Who sees it:** Signed-in PRODUCER users with an existing profile

## Purpose
Editor for the producer profile: company archetype, name, location, and website, saved via a single PATCH.

## Entry points
- `router.push('/producer-profile-edit')` from the producer Account tab's Company profile row (`app/(tabs)/me.tsx`).

## UI structure
- Sheet header: Cancel leading, "Company profile" centred, Save trailing.
- Order (UI/UX step 4b): the logo, the name, the account group and type, the website; then the contact person (organisations), the year founded, the location, and the about and social links. A marked place waits for country, portfolio links and the read-only phone.
- Two collapsible `ExpandableCard`s:
  - Role — OptionRows for the four company types (studio / agency / freelance / brand); summary shows current type.
  - Profile — name input (label "Your professional name" for freelance, else "Company name"), Governorate chips, City chips, "Website or link" input; summary joins name · city, governorate · website.
- Bottom: "Save changes" primary button.

## States
- Loading: centered `ActivityIndicator`.
- Load error: "Something went wrong" + message + "Back". 401 on load or save → `clearSession()` + replace `/role-splash`.
- Save button always tappable (disabled only while saving); on tap, blocking reasons toast: company/freelance name required (≥ 2 chars), city required, plus Zod issues from `UpdateProducerProfileInput`.
- Save success: toast "Profile saved."

## Actions & navigation out
- Mount → `GET /producers/me`.
- "Save changes" → `PATCH /producers/me` → success toast → `safeBack(router, '/(tabs)')`.
- "Cancel" → `safeBack(router, '/(tabs)')` without saving.

## Notes
- Governorate chips auto-expand to the full list when the saved governorate isn't in the popular four (Cairo/Giza/Alexandria/Qalyubia) so the selected chip is always visible.
- Changing governorate resets city to `''`.
- `ExpandableCard` is an inline duplicate of the one in `profile-edit.tsx` (comment says extract on a third caller). A `canSave` boolean is computed but unused, same as the talent editor.
