# Tab bar (bottom navigation)

**Route:** `/(tabs)` · **File:** `app/(tabs)/_layout.tsx`
**Who sees it:** all signed-in users; role decides which tabs are visible

## Purpose
Defines the bottom tab bar for the whole signed-in app: a floating capsule (docked on web) with a 24 pt symbol over a caption label. Ink does the selecting (active = ink label + filled symbol, the rest secondary + outline); no amber in the bar. Role decides which tabs are visible.

## Entry points
Rendered by expo-router for every `/(tabs)/*` route once the user is signed in.

## UI structure
Registered tabs in order (SF Symbol icons, Material mapping on Android; RN flips the order in RTL):
- `hub` — "Today" — **talent only**
- `projects` — "Projects" — **producer only**
- `explore` — "Roles" — **talent only**
- `discover` — "Talent" — **producer only**
- `applications` — "Apps" — **talent only**
- `bookings` — retired Bookings tab, a redirect (Projects for producers, Applications for talent); **never shown**
- `messages` — "Messages" — **both roles**
- `me` — "Profile" (talent) / "Account" (producer) — **both roles**
- `index` — alias for Me (redirect); **never shown**

Effective bars: talent = Today | Roles | Apps | Messages | Profile; producer = Projects | Talent | Messages | Account.

## States
- Role read from `useSession()`; `isProducer` only true when `status === 'signed-in'` and `role === Roles.PRODUCER` — so during session hydration every role-gated tab renders as if talent (producer tabs hidden).

## Actions & navigation out
- Tab presses use `HapticTab` (haptic feedback button); each tab routes to its screen.

## Notes
- Hidden tabs use `tabBarItemStyle: { display: 'none' }` rather than unmounting — direct deep-links and stored notification routes to a hidden tab still resolve (each screen defends itself or redirects).
- Tab bar background (floating capsule on iOS and Android): Liquid Glass on iOS 26+, system chrome blur on older iOS, opaque `surface` with a `borderControl` outline and soft shadow on Android, web and under Reduce Transparency (`components/ui/tab-bar-background.tsx`, `src/lib/tab-bar-layout.ts`, on the shared floating-chrome rule in `src/lib/floating-chrome.ts`). Besides the chrome kit (DESIGN.md, Materials), the only glass in the app's own code.
- Not `NativeTabs` yet: hidden native tabs cannot be navigated to, which breaks the `bookings` / `index` redirects and role-dependent bars. See DESIGN.md, Materials.
