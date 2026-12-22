# Tab bar (bottom navigation)

**Route:** `/(tabs)` · **File:** `app/(tabs)/_layout.tsx` · **Bar:** `src/design/components/TabBar.tsx`
**Who sees it:** all signed-in users; role decides which tabs the bar shows

## Purpose
The bottom tab bar for the whole signed-in app: a floating glass capsule (docked on web) with a 25 pt symbol over an 11 pt label. The selected tab sits on the **lens**, a warm highlight one tab wide that glides to it (it jumps when motion is reduced); its symbol fills and its label and symbol take the lens ink.

## Entry points
Rendered by expo-router for every `/(tabs)/*` route once the user is signed in.

## UI structure
Bars (in order; the row follows the layout direction, so it runs right to left in Arabic):
- Talent: `hub` "Today" · `explore` "Roles" · `messages` "Messages" · `me` "Profile"
- Producer: `projects` "Projects" · `discover` "Talent" · `messages` "Messages" · `me` "Account"

Registered but never in a bar (redirects, so stored routes resolve):
- `applications` — the retired talent Applications tab → `/my-applications` (keeps `?segment`)
- `bookings` — the retired Bookings tab → Projects (producer) or My applications (talent)
- `index` — alias for Me

## States
- Role read from `useSession()`; `isProducer` only true when `status === 'signed-in'` and `role === Roles.PRODUCER`, so during session hydration the talent bar shows.
- With focus on a route that has no tab (a redirect), the lens hides.

## Actions & navigation out
- A tab press emits `tabPress` and switches tab unless prevented; a long press emits `tabLongPress`. A light haptic on press-in (iOS).
- Each item is a `tab` with its selected state and label for screen readers.

## Notes
- Material: a `MaterialSurface` in the `bar` tone, so Liquid Glass on iOS 26+ and its solid twin under Reduce Transparency, Increase Contrast, on older iOS, Android and web (DESIGN.md, Materials). The lens is a gradient over glass and the flat `lens.solid` on the solid twin.
- Geometry and the lens maths are `src/lib/tab-bar-layout.ts` (tested): 66 high, 5 padding, 16 from the sides, lifted onto the safe-area line. The bar reports its height to the navigator, and tab screens leave room with `useTabBarInset()`.
- Not `NativeTabs`: see DESIGN.md, Materials.
