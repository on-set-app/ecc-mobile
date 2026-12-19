# Design

> The visual world is ON-SET 2 "Call Sheet". Full tokens, components and rules live in the design system (https://claude.ai/artifact/1maFof3nZZVrwQTAw1SHRK). This file is the short, binding version every screen is checked against. Mode for all app screens: **Operate** (the user completes a task; precision and restraint over expression).

## Foundations, in priority order

1. **The platform owns the structure.** Navigation bar, sheets, alerts, menus, pickers, switches, swipe actions and context menus are the system's own (`expo-router` stack, `@expo/ui`). They are configured, never redrawn. The tab bar is the one exception for now: a JS capsule that follows the system's look (see Materials for why it is not `NativeTabs` yet).
2. **Content leads; chrome is quiet.** Headshots, posters and showreels are the content. Brand shows in tint, type, the slate and copy, never in custom bars.
3. **Hierarchy comes from the type ramp and grouping, not from boxes or colour.**

## Navigation rules

- Tab roots: large title, bar items trailing (bell, add, edit). No sticky primary button on a tab root; its actions live in the bar or in the content.
- Every pushed screen has Back on the leading side and keeps the edge swipe. Opened from a notification, Back returns to the tab root.
- A pushed screen with one committing action (Apply, Accept offer, View offer) shows it in a bottom bar and **hides the tab bar**. Two bars never stack.
- Stepping through a list from a detail screen (next or previous applicant) uses up and down chevrons in the bar, the Mail idiom, so it never reads as Back.
- Sheets for focused sub-tasks: grabber, swipe to dismiss, Cancel leading and the verb trailing.

## Layout rules

- **Lead with the answer.** A detail screen puts the deciding facts in one line under the title, for example "EGP 4,000 / day · 12–16 Dec · Cairo". Secondary facts follow as an inset grouped list: label leading, value trailing, hairline separators.
- **No spec-sheet grids** of icon, label and value cells. The one exception is the offer card, which is a ticket.
- **No card around every section.** Group with the inset list surface; keep cards for things you tap as a whole (a role, a project, a person).
- **One status per item**, in a fixed spot (trailing on rows, top of the detail). Verification is a check next to the name; match is plain text.
- **No hero-metric blocks** (big number plus small label). Counts go into a sentence: "4 of 4 checks · 3 of 4 skills · rated 4.8 by 3".
- **No small label above a heading**. The heading carries itself. Reference numbers are data, set in mono, never in place of a localised word.
- Spacing: 16 screen margin, 12 inside a section, 24 between groups, 32 between sections. Rows from 48 high.

## Noise budget (from the 2026-11-08 HIG audit)

- **Say each thing once per screen.** A status, a date or a fee appears on the most specific element only. No countdown chip next to the real date; use relative wording ("Due tomorrow, 6 PM") only inside 48 hours.
- **Three status tones only:** neutral (Sent, Seen, Not this time, Closed), accent text (Shortlisted, Offer), green (Booked, Verified). No blue, no green fees, no icons inside status tags.
- **Boxes only when the user can act** or would lose something. Everything else is a footnote under the thing it explains. Each promise ("Free to apply", "Paid directly", "Contact hidden") appears once per flow, at the moment of decision.
- **Text buttons are never underlined.** Bar actions are plain text or a glyph; the bell appears only on the home tab, with an unread dot.
- **Modal grammar:** a form sheet has Cancel leading and the verb trailing in the header. Apply, Accept offer and Make an offer keep one big footer button. A read-only sheet has only Done. A multi-step flow has Cancel on step 1 and Back after that, never Back and X together.
- **Fact rows and skills are text**: label leading, value trailing, no glyphs. Chips only where they are tappable filters or pickers.
- **Producer lists:** at most two control rows above the first item. Switch the role from the title menu, and put view, sort and select in "…".

## Copy and consent

- Consent is a sentence under the action ("By continuing you agree to the Terms and Privacy Policy"), not a checkbox gate, unless the law requires an explicit tick.
- Helper text sits in the field it explains (for example, "We'll email you a 6-digit code" under Email), not in a separate box.

## Colour, type, shape (unchanged, binding)

- Paper and ink grounds, one Slate Amber accent for the single primary action, the current step and the Booked moment. Ink does the selecting. Green only for verified and confirmed. Tally red only for recording and unread badges.
- IBM Plex Sans and Plex Sans Arabic at the iOS text-style sizes; Plex Condensed for one display line per screen; Plex Mono for slate data only.
- Concentric corners: lists and cards 16, media 12, buttons 14, pills for chips and segments.
- The talent profile's hero photo is the one larger corner: `radius.hero` (28). Nothing else uses it.
- Button variants: `primary` (the one amber fill per screen), `secondary`, `tinted`, `ghost`, `destructive`, `success`, and `outline` (surface fill, `border` hairline, ink label) for the action that sits beside the amber primary, such as Preview profile next to Edit profile.

## Materials (glass)

Liquid Glass is the navigation layer, never the content (Apple HIG, iOS 26 and 27). iOS 27 lets people slide glass from clear to fully tinted, so no screen may depend on glass for its look.

- **Glass stays on floating chrome only:** controls that float over content. That is the tab bar capsule; the round buttons at the top of a screen (back, settings, more, share); the floating action bar (Save, Share, Invite to project, Apply); the controls laid over photos (arrows, shot label, counter, Edit photos); and the nav-bar items, sheets and menus where iOS draws glass by itself (no code of ours).
- **Never on content:** cards, rows, the offer card, status tags, buttons inside the page (Edit profile, Preview profile, View offer), chips, segmented controls inside content, text fields, sheet content and long text (Arabic above all). These are solid design-system surfaces: `surface` / `bg` tokens, `border` hairline, the radius tokens.
- **Never glass on glass**, such as a glass button inside a sheet. Inside the floating action bar the round secondaries are a solid `chip` fill; only the amber primary is tinted glass (glassProminent-style), drawn in one `GlassContainer` with the bar's glass so the two compose as the system's own glass groups do. Kit components never render each other (the guard allows type imports between them only).
- **Every glass surface has a solid twin.** One rule decides it for all floating chrome (`floatingChromeKind` in `src/lib/floating-chrome.ts`, tested): Liquid Glass (`expo-glass-effect`) on iOS 26+ when transparency is allowed; otherwise the same shape solid, `surface` with a `borderControl` outline (a hairline; a full point, `size.outlineStrong`, under Increase Contrast) and the `shadowFloat` lift (solid `accent` for the primary). It is solid on Android, web, older iOS, and iOS with Reduce Transparency or **Increase Contrast** (`isDarkerSystemColorsEnabled`, `hooks/use-increase-contrast.ts`). The tab bar follows the same rule with one more step: older iOS keeps the system chrome blur (`expo-blur`) behind the capsule (`tabBarBackgroundKind`). Layout, colour and type are identical on iOS and Android; only this material differs.
- **Readable with glass clear, tinted or off (iOS 27).** Labels on glass use the text tokens (ink, `accentContrast` on the amber tint) over a translucent veil of the solid twin (`chromeVeil`, `chromeVeilAccent`) laid between glass and label. `scripts/check-contrast.ts` checks the veil alone over pure black and pure white photos, so no contrast depends on the glass.
- **Pressed without motion.** Pressed chrome swaps its fill (`pressedFill`, `accentPressed`; on glass the veil turns into that fill), so there is feedback with Reduce Motion on; the press scale is extra.
- **The chrome kit** (`src/design/components`), drawn on `components/ui/chrome-material.tsx`, the one place the app draws Liquid Glass:
  - `RoundButton`: a 48 circle with an icon and a required `accessibilityLabel`; `size="compact"` is the 44 photo arrow in a 48 hit box; `mirrored` flips directional chevrons in RTL.
  - `FloatingActionBar`: a 76 capsule above the home indicator (or above the tab bar on a tab screen) with up to two round secondaries (`selected` for a toggle such as Save) and one primary (`loading`, `disabled`, and `done` for an inert neutral "Applied"). The primary's label wraps to two lines before it shrinks, and its trailing glyph drops on narrow screens. The bar steps aside while the keyboard is up. Screens pad their scroll content with `useFloatingActionBarInset()`. On a tab screen it sits above the tab bar; a pushed screen with a committing action still hides the tab bar (Navigation rules).
  - `OverlayChip` (shot label, "1/4" counter) and `OverlayPill` ("Edit photos") over photos.
  - With no `primary`, `FloatingActionBar` is a compact capsule of its secondaries only, against the trailing edge; pass `useFloatingActionBarInset({ shown })` whether the screen draws a bar at all.
  - `StatusBarBackdrop`: a solid `bg` strip behind the status bar (not glass) for screens that hide the navigation bar and float round buttons over their content. Render the backdrop and then the floating top row as the **first children of the screen root**, so screen readers reach Back first, and lift both with `FLOATING_CHROME_LAYER` (`zIndex` and `elevation`; Android orders siblings by elevation first).
- **Guard:** `src/design/glass-usage.test.ts` fails when a glass or blur view is imported outside the chrome material files, or when those files are imported by anything but the tab bar and the chrome kit. Adding a file to either list is a design decision and needs the solid fallback above.

### Why the tab bar is not `NativeTabs` yet (re-checked 2026-12, expo-router 58.0.29)

The system tab bar would bring glass and shrink-on-scroll for free, but today it would break routes and the two-platform rule:

1. **Hidden tabs are unreachable.** `NativeTabs.Trigger hidden` drops the route from the navigator ("cannot be navigated to in any way"). Stored notification routes and back fallbacks name `/(tabs)/bookings` (the retired-Bookings redirect) and `/(tabs)` (the Me alias), so they would land on not-found.
2. **Role-dependent bars.** Talent and producer bars differ. With the JS bar every route stays registered and a cross-role link is redirected by its screen; with `NativeTabs` the other role's tabs must be `hidden`, which makes them unreachable (1), and changing the set remounts the navigator and resets its state.
3. **Labels and icons.** Native labels take font family, size and weight but no line height; our own label element exists because the navigator's box clipped Plex Arabic marks. Icons become SF Symbol / drawable names, so the shared select effect (`TabBarIcon`, motion guideline) goes. Neither can be checked without a device.
4. **Android diverges.** `NativeTabs` on Android is the docked Material bottom navigation, not the floating capsule, and its height differs per platform and iOS version, so `useTabBarInset` and the toast clearance would need re-measuring on devices.

The tab bar has no badges today (the unread dot is on the home bell), so badges do not block it.

**What would unblock it:** fold `/(tabs)/bookings` and `/(tabs)` into existing screens in `src/lib/notice-route.ts` (like the retired Calendar and Tapes routes) and point the profile editors' back fallback at `ACCOUNT_TAB_HREF`, then delete both redirect files; give each role its own tab layout, or accept a remount at sign-in, with cross-role links redirected outside the navigator; native label line height (or a device check that Plex Arabic is not clipped); and either accepting the docked Material bar on Android or keeping the JS capsule there. Then switch on an iPhone (iOS 18 and 26+) and an Android phone, with the old bar kept behind one constant.

## Banned (from Impeccable's quality floor and Expo's native-slop list)

Hand-drawn navigation bars, custom back gestures, web-style centered modals for picking, emoji icons, decorative gradients other than the media scrim, shadows on content in light mode, 1px borders around every container, `TouchableOpacity`, grand entrance animations on routine screens, small labels above headings.

## Verification

Screens are judged on a 393×852 frame in both languages and both themes, then on a simulator (`xcrun simctl io booted screenshot`) with Dark Mode and a large Dynamic Type size before any release.
