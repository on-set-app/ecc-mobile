# Edit Talent Profile

**Route:** `/profile-edit` (modal, slide-from-bottom) · **File:** `app/profile-edit.tsx`
**Who sees it:** Signed-in TALENT users with an existing profile

## Purpose
Full editor for the talent profile: headshot, gallery, identity, bio, craft (categories/skills/dialects), and social links, saved as one PATCH (gallery excepted).

## Entry points
- `router.push('/profile-edit')` from the talent home tab (`app/(tabs)/index.tsx` — edit buttons and the completeness card).

## UI structure
- Top bar: "Cancel" left (discards edits), centered title "Edit profile".
- Scroll of collapsible `ExpandableCard`s (title + one-line summary; "+"/"−" to expand), preceded by:
  - Headshot `AvatarPicker` (128pt, tap to pick + upload) with caption "Tap to add a headshot" / "Tap to change".
- Cards: Gallery (embeds `GalleryManager` — cover/reorder/delete, talks to `/media` itself), Identity (display name, height, "Open to travel for shoots"), Bio (multiline, 500-char counter), Craft (categories max 4, skills max 30, dialects), Social links (`SocialLinksEditor`, per-platform handle/URL).
- Bottom: "Save changes" primary button.

## States
- Loading: centered `ActivityIndicator`.
- Load error: "Something went wrong" + message + "Back" button. 401 on load → `clearSession()` + replace `/role-splash`.
- Save button is always tappable (disabled only while saving); invalid state is reported on tap as a toast listing every blocking reason (name < 2 chars, no category, height out of 100–230, invalid social handles, plus Zod issues).
- Save success: toast "Profile saved."

## Actions & navigation out
- Mount → `GET /talents/me`.
- "Save changes" → Zod `UpdateTalentProfileInput` → `PATCH /talents/me` → success toast → `safeBack(router, '/(tabs)')`. 401 during save → clear session + `/role-splash`.
- "Cancel" → `safeBack(router, '/(tabs)')` without saving.
- Avatar upload and gallery mutations happen immediately via their own components (outside the PATCH payload); gallery cover changes sync back into the local `photoUrl`.

## Notes
- `socialLinks` is a full-array replace — clearing every row clears the public icon row; invalid rows block the save (they're not silently dropped at save time).
- Cards use solid `Surface` (not glass) because live BlurView inside a ScrollView tanks iOS FPS.
- A `canSave` boolean is computed but unused for disabling — by design the button surfaces reasons instead of being pre-disabled.
