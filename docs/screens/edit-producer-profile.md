# Edit Producer Profile

**Route:** `/producer-profile-edit` (modal, slide-from-bottom) · **File:** `app/producer-profile-edit.tsx`
**Who sees it:** Signed-in PRODUCER users with an existing profile

## Purpose
Editor for the producer profile: company archetype, name, location, and website, saved via a single PATCH.

## Entry points
- `router.push('/producer-profile-edit')` from the producer Account tab (`app/(tabs)/me.tsx`, `onEdit`).

## UI structure
- Top bar: "Cancel" left, centered title "Edit profile".
- Two collapsible `ExpandableCard`s:
  - Role — OptionRows for the four company types (studio / agency / freelance / brand); summary shows current type.
  - Profile — name input (label "Your professional name" for freelance, else "Company name"), Governorate chips, City chips, "Website or link" input; summary joins name · city, governorate · website.
- Bottom: "Save changes" primary button.
- UX phase B3b (`ProducerPresenceFields.tsx`): the website must be an https link with a host (http is upgraded by the schema; a website stored before the rule is kept, and only a changed one is sent, emptied as `null`). Where the server sends `country`: up to five https portfolio links (Add a link / Remove; empty boxes are left out; a full replace) and a Country row opening a searchable sheet of the ISO 3166-1 alpha-2 countries in English and Arabic (`src/lib/country-labels.ts`; the current one on top). A stored code this build does not know is kept and shown as the code (EG is then on top of the sheet), and `country` is sent only when the producer picked one. Portfolio boxes keep stable keys as boxes are removed. The sign-in phone shows read-only under the location (`phone`, owner view only), footer "Your sign-in number. Only you see it here."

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
