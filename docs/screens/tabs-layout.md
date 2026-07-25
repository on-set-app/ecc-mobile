# Tab bar (bottom navigation)

**Route:** `/(tabs)` · **File:** `app/(tabs)/_layout.tsx`
**Who sees it:** all signed-in users; role decides which tabs are visible

## Purpose
Defines the bottom tab bar for the whole signed-in app. Icon-only tabs (`tabBarShowLabel: false`); active state is the brand-gold tint. Role gating hides tabs per user type.

## Entry points
Rendered by expo-router for every `/(tabs)/*` route once the user is signed in.

## UI structure
Registered tabs in order (SF Symbol icons, LTR order — RN auto-flips in RTL):
- `explore` — "Explore", `paperplane.fill` — **talent only**
- `projects` — "Projects", `film.fill` — **producer only**
- `discover` — "Discover", `magnifyingglass` — **producer only**
- `applications` — "Applications", `checkmark.seal.fill` — **talent only**
- `bookings` — "Bookings", `calendar.badge.checkmark` — **producer only**
- `messages` — "Messages", `bubble.left.fill` — **both roles**
- `index` — "Profile", `person.fill` — **both roles**

Effective bars: talent = Explore | Applications | Messages | Profile; producer = Projects | Discover | Bookings | Messages | Profile.

## States
- Role read from `useSession()`; `isProducer` only true when `status === 'signed-in'` and `role === Roles.PRODUCER` — so during session hydration every role-gated tab renders as if talent (producer tabs hidden).

## Actions & navigation out
- Tab presses use `HapticTab` (haptic feedback button); each tab routes to its screen.

## Notes
- Hidden tabs use `tabBarItemStyle: { display: 'none' }` rather than unmounting — direct deep-links to a hidden tab still resolve (each screen defends itself; see discover/projects/bookings docs).
- Tab bar background: iOS uses `theme.glass`, Android uses solid surface color per scheme; hairline top border.
