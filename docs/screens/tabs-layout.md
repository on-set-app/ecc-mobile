# Tab bar (bottom navigation)

**Route:** `/(tabs)` · **File:** `app/(tabs)/_layout.tsx` · **Tabs:** `src/lib/tab-bar-layout.ts`
**Who sees it:** all signed-in users; role decides which tabs the bar shows

## Purpose
The bottom tab bar for the whole signed-in app. It is the platform's own (expo-router `NativeTabs`): the Liquid Glass tab bar on iOS 26+, the translucent bar on older iOS, the Material bottom navigation bar on Android. SF Symbols on iOS (outline, filled when selected), Material Symbols on Android (`TAB_SYMBOLS`); the selected tab takes the amber ink (`accentText`).

## Entry points
Rendered by expo-router for every `/(tabs)/*` route once the user is signed in (the layout carries the route guard).

## UI structure
Bars (in order; the bar mirrors for Arabic, Today at the right):
- Talent: `hub` "Today" · `explore` "Roles" · `messages` "Messages" · `me` "Profile"
- Producer: `projects` "Projects" · `discover` "Talent" · `messages` "Messages" · `me` "Account"

Each tab is its own stack (`TabRootStack`, `app/(tabs)/<tab>/_layout.tsx`) with the native navigation bar and, on iOS, the large title. The URL stays `/<tab>`.

Registered but never in a bar: the other role's tabs, `applications`, `bookings` and `index`. NativeTabs shows the role's first tab for them; stored routes naming them are rewritten first (`RETIRED_TAB_ROUTES`, `src/lib/notice-route.ts`).

## States
- Role read from `useSession()`; `isProducer` only true when `status === 'signed-in'` and `role === Roles.PRODUCER`, so during session hydration the talent bar shows. A role change rebuilds the bar.

## Actions & navigation out
- The system handles presses, selection, haptics and accessibility; each item's accessibility label is its tab label (the e2e flows tap it).
- My applications, Saved roles, Saved talent and Notifications are root stack screens pushed over the tabs: they cover the bar and Back returns to the tab.

## Notes
- Labels ask for the app's faces (Inter Medium, Plex Sans Arabic Medium) through the bar's label style.
- Insets: a tab root's list takes `contentInsetAdjustmentBehavior="automatic"` on iOS, so UIKit insets it for both bars; Android insets the tab screen above the bar. Nothing pads for the bar by hand.
- The toast clears the bar by a fixed height (`nativeTabBarClearance`: 49 pt iOS, 80 dp Android), since NativeTabs reports no height.
