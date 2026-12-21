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
- B3b (backend head 30ae36b), governorate and city by the effective country (the one picked, else the stored one, else EG; `src/lib/producer-profile-update.ts`):
  - EG: the governorate and city picker as before, required.
  - Any other country: two text fields, "Governorate or region" and "City", 1–80 characters each, sent with control, bidi and invisible characters stripped ("Enter 1 to 80 characters."). The server redacts contact details.
  - Picking EG keeps a listed governorate (the draft's, else the stored one) and otherwise clears the picker, so Save asks "Pick your governorate."; the server's 400 at `governorate` shows under the picker too.
  - Picking another country keeps the values (the stored ones if the picker was cleared) in the text fields. A governorate that is still an untouched listed key is pre-filled with its name in the UI language ("القاهرة" in Arabic), with its city likewise; whatever the fields hold is sent.
  - Free text is cleaned like the server does: every control and format character (`\p{Cc}`, `\p{Cf}`) stripped, then trimmed.
- B3b links that give out a phone: wa.me, whatsapp.com, viber.com, viber.click (and subdomains) and t.me/+<digits> are refused under that link ("This link shares a phone number. Use another link."). Each portfolio box is its own form field, so a client error, or the server's 400 at `portfolioLinks.<i>` or `website`, sits under that exact link. The sent list leaves out empty boxes, upgrades http and drops repeats, so `<i>` is mapped back to its box (`portfolioLinksToSend`, `issuesAtPortfolioBoxes`) for the client schema's issues and the server's alike. Removing a box clears its error and moves the later boxes' errors up with them (`removeListRow` in useFormErrors); a refused link the app sees as a valid https link gets the phone copy (the server's wider phone-in-path rule). An unchanged stored website is not checked.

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
